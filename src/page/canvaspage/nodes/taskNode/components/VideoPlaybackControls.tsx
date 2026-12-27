// 在画布视频封面上按需播放原片，处理本次悬停的加载超时、手动重试与播放控制。
import React from 'react'
import { IconPlayerPauseFilled, IconPlayerPlayFilled, IconRefresh, IconVolume, IconVolume2, IconVolume3 } from '@tabler/icons-react'
import { useStore, useStoreApi } from '@xyflow/react'
import { Button } from '@/components/AppButton'
import { Slider } from '@/components/ui/slider'
import type { VideoPreviewPhase } from '../useVideoPreview'
import { getVideoPreviewCache } from '../videoPreviewCache'
import './videoPlaybackControls.less'

const LOAD_TIMEOUT_MS = 10_000
type LoadStatus = 'loading' | 'ready' | 'failed'

type VideoPlaybackProps = {
  phase: VideoPreviewPhase
  src: string
  poster?: string
  fixedFrame: boolean
  onLeave: () => void
  onEvict: () => void
}

// 按播放器实际时间显示分秒，未知时长与零秒分开显示。
function formatTime(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`
}

// 只处理媒体控件使用的按键，防止空格平移画布或方向键移动节点。
function handleControlKey(event: React.KeyboardEvent) {
  if ([' ', 'Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'].includes(event.key)) {
    event.stopPropagation()
  }
}

// 同一按钮按加载和播放状态切换图标，加载期间由共享按钮显示转圈并阻止重复点击。
function VideoPlayButton({ status, playing, onClick }: {
  status: LoadStatus
  playing: boolean
  onClick: () => void
}) {
  const failed = status === 'failed'
  const loading = status === 'loading'
  const Icon = failed ? IconRefresh : playing ? IconPlayerPauseFilled : IconPlayerPlayFilled
  const label = failed ? '重新加载视频' : loading ? '视频加载中' : playing ? '暂停视频' : '播放视频'
  return <Button type="button" variant="ghost" size="icon-sm" loading={loading} className="disabled:opacity-100"
    aria-label={label} title={failed ? label : undefined} onClick={onClick}>
    {!loading && <Icon className="size-5" aria-hidden />}
  </Button>
}

// 鼠标或键盘进入音量区时向上展开滑块，失败后播放器已释放，只保留按钮占位。
function VideoVolumeControl({ volume, disabled, onChange, onToggle }: {
  volume: number
  disabled: boolean
  onChange: (value: number) => void
  onToggle: () => void
}) {
  const VolumeIcon = volume === 0 ? IconVolume3 : volume < 0.5 ? IconVolume2 : IconVolume
  return <div className="video-playback-volume relative">
    <Button type="button" variant="ghost" size="icon-sm" disabled={disabled} aria-label={volume === 0 ? '取消静音' : '静音'} onClick={onToggle}>
      <VolumeIcon className="size-[18px]" stroke={1.7} aria-hidden />
    </Button>
    {!disabled && <div className="video-playback-volume-panel absolute bottom-full left-1/2 -translate-x-1/2 pb-1">
      <div className="flex h-24 w-8 justify-center rounded-lg bg-black/80 py-2.5">
        <Slider orientation="vertical" thumbAriaLabel="视频音量" value={[Math.round(volume * 100)]}
          onValueChange={value => onChange((typeof value === 'number' ? value : value[0]) / 100)} />
      </div>
    </div>}
  </div>
}

// 悬停时协调加载、播放和重试。就绪原片按自然比例接替封面，移出或失败后恢复封面。
export function VideoPlaybackControls({ phase, src, poster, fixedFrame, onLeave, onEvict }: VideoPlaybackProps) {
  const active = phase === 'active'
  const cache = getVideoPreviewCache(useStoreApi().getState)
  // 空闲项不随缩放重渲染。节点过小时等比收小以保留进度条。
  const controlScale = useStore(state => phase === 'cached' ? 1 : 1 / Math.max(0.65, state.transform[2]))
  const videoRef = React.useRef<HTMLVideoElement>(null)
  const resumeAfterSeek = React.useRef(false)
  const [playing, setPlaying] = React.useState(false)
  const [status, setStatus] = React.useState<LoadStatus>('loading')
  const failed = status === 'failed'
  const [time, setTime] = React.useState(0)
  const [duration, setDuration] = React.useState(0)
  const [canSeek, setCanSeek] = React.useState(false)
  const [volume, setVolume] = React.useState(0)

  // 已缓冲的播放器可能不再触发 canplay。浏览器限制自动播放时允许手动播放，资源错误交给刷新按钮。
  function play(video: HTMLVideoElement) {
    setStatus(video.readyState < HTMLMediaElement.HAVE_FUTURE_DATA ? 'loading' : 'ready')
    void video.play().catch(error => {
      // 主动暂停或上次加载的异步拒绝不能改变新播放器的按钮。
      if (videoRef.current !== video || error.name === 'AbortError') return
      setPlaying(false)
      setStatus(error.name === 'NotAllowedError' ? 'ready' : 'failed')
    })
  }

  // 只给正在等待播放的悬停项计时。请求成功、移出或卸载时取消，手动刷新重新计时。
  React.useLayoutEffect(() => {
    if (!active || status !== 'loading') return
    const timer = window.setTimeout(() => setStatus('failed'), LOAD_TIMEOUT_MS)
    return () => window.clearTimeout(timer)
  }, [active, status])

  // 失败时卸载原片并终止网络请求，重试创建独立的媒体元素，隔离迟到的媒体事件。
  React.useLayoutEffect(() => {
    const video = videoRef.current
    if (video) return () => cache.release(video)
  }, [cache, failed])

  React.useLayoutEffect(() => {
    if (failed) {
      resumeAfterSeek.current = false
      // 失败项已从缓存释放，移出时直接收起控制栏，下次悬停按首次加载处理。
      if (!active) onEvict()
      return
    }
    const video = videoRef.current!
    if (!active) {
      resumeAfterSeek.current = false
      cache.park(video)
      return
    }
    cache.activate(video, src, onLeave, onEvict)
    // 复用原片不会再次触发 loadedmetadata，不能把可跳转区间重置为空。
    syncTimeline(video)
    setTime(video.currentTime)
    setVolume(0)
    setPlaying(false)
    play(video)
  }, [active, cache, failed, src, onLeave, onEvict])

  // 失败后点击立即重新挂载播放器，不再等待首次悬停的延迟。
  function handlePlayClick() {
    if (failed) {
      setStatus('loading')
      return
    }
    const video = videoRef.current
    if (video) video.paused ? play(video) : video.pause()
  }

  // 有时长的媒体也可能不支持跳转。只读浏览器时间轴，避免写入 currentTime 后意外回到开头。
  function syncTimeline(video: HTMLVideoElement) {
    const { duration, seekable } = video
    const known = Number.isFinite(duration) && duration > 0
    setDuration(known ? duration : 0)
    setCanSeek(known && seekable.length > 0 && seekable.end(seekable.length - 1) > 0)
  }

  // 暂停缓存期间无须跟踪网络进度，下次激活时再读取当前时间轴。
  function handleTimeline(event: React.SyntheticEvent<HTMLVideoElement>) {
    if (active) syncTimeline(event.currentTarget)
  }

  // 在滑块响应轨道按下前暂停，Base UI 的指针捕获会让移出画面的拖动持续到松手。
  function startSeek(event: React.PointerEvent) {
    const video = videoRef.current
    if (!video || !canSeek || event.button !== 0) return
    resumeAfterSeek.current = !video.paused
    if (resumeAfterSeek.current) video.pause()
  }

  // 按住滑块但没有移动也要恢复播放，不能只依赖值发生变化时的提交回调。
  function finishSeek() {
    const video = videoRef.current
    if (!video || !resumeAfterSeek.current) return
    resumeAfterSeek.current = false
    play(video)
  }

  // 拖动时立即更新已播放时间和画面，不等待浏览器下一次 timeupdate。
  function seek(value: number | readonly number[]) {
    const video = videoRef.current
    if (!video || !canSeek) return
    video.currentTime = typeof value === 'number' ? value : value[0]
    setTime(video.currentTime)
  }

  // 滑到零只切换静音，以便再次点喇叭时恢复前一次音量。
  function changeVolume(value: number) {
    const video = videoRef.current
    if (!video) return
    if (value > 0) video.volume = value
    video.muted = value === 0
    setVolume(value)
  }

  return <>
    {!failed && <video ref={videoRef} hidden={!active} poster={poster} muted loop playsInline preload="none" aria-hidden="true"
      onError={active ? () => setStatus('failed') : onEvict}
      onPlay={active ? () => setPlaying(true) : undefined} onPause={active ? () => setPlaying(false) : undefined}
      onLoadedMetadata={handleTimeline} onDurationChange={handleTimeline} onProgress={handleTimeline}
      onCanPlay={event => { handleTimeline(event); if (active) setStatus('ready') }}
      onPlaying={active ? () => setStatus('ready') : undefined}
      onTimeUpdate={active ? event => setTime(event.currentTarget.currentTime) : undefined}
      className={`video-content-playback pointer-events-none rounded-[12px] w-full ${active && status === 'ready' && !fixedFrame
        ? 'video-content-natural h-auto' : 'absolute inset-0 h-full object-contain'}`} />}
    {phase !== 'cached' && <div inert={!active} style={{ paddingTop: 28 * controlScale }}
      className={`video-playback-overlay pointer-events-none absolute rounded-b-[12px] inset-x-0 bottom-0 duration-150 ${active ? 'animate-in fade-in' : 'animate-out fade-out fill-mode-forwards'}`}>
      <div role="group" aria-label="视频播放控制"
        style={{ zoom: controlScale }}
        className="video-playback-controls nodrag nopan nowheel pointer-events-auto mx-2.5 mb-1 flex h-9 items-center gap-2 text-xs font-medium text-white tabular-nums"
        onPointerDown={event => event.stopPropagation()} onMouseDown={event => event.stopPropagation()}
        onClick={event => event.stopPropagation()} onDoubleClick={event => event.stopPropagation()}
        onKeyDown={handleControlKey} onKeyUp={handleControlKey}>
        <VideoPlayButton status={status} playing={playing} onClick={handlePlayClick} />
        <span>{formatTime(time)}</span>
        <Slider className="min-w-0 flex-1" thumbAriaLabel="播放进度" disabled={failed || !canSeek}
          max={duration || 1} step={0.01} largeStep={1} value={[duration ? Math.min(time, duration) : 0]}
          onPointerDownCapture={startSeek} onPointerUp={finishSeek} onPointerCancel={finishSeek}
          onLostPointerCapture={finishSeek} onValueChange={seek} />
        <span>{duration ? formatTime(duration) : '--:--'}</span>
        <VideoVolumeControl volume={volume} disabled={failed} onChange={changeVolume}
          onToggle={() => { if (videoRef.current) changeVolume(volume ? 0 : videoRef.current.volume) }} />
      </div>
    </div>}
  </>
}
