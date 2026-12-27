// 画布音频播放器：固定音波按播放位置区分深浅，叠加圆角底板和进度线；仅播放按钮处理媒体交互。
import React from 'react'
import { IconPlayerPauseFilled, IconPlayerPlayFilled } from '@tabler/icons-react'
import { Button } from '@/components/AppButton'
import { stopNodeContentModifierEvent } from '../../nodeContentSelection'

// 将浏览器已播放时间显示为固定宽度的分秒文字，保留空值占位规则。
function formatTime(value: number | null): string {
  if (value === null) return '--:--'
  const seconds = Math.max(0, Math.floor(value))
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}

// 仅隔离播放按钮消费的激活键；不拦截画布方向键或公共快捷键。
function handleControlKey(event: React.KeyboardEvent<HTMLDivElement>) {
  if (!event.ctrlKey && !event.metaKey && !event.altKey && [' ', 'Enter'].includes(event.key)) event.stopPropagation()
}

// 展示随进度区分深浅的固定音波、进度线与播放按钮；总时长使用接口秒字段，进度只使用浏览器播放状态，卸载时停止音频与动画。
export function AudioPlayer({ url, title, durationSeconds, onRequestSelect }: {
  url: string
  title?: string | null
  durationSeconds?: number | null
  onRequestSelect: (event: React.PointerEvent<HTMLElement>) => void
}) {
  const audioRef = React.useRef<HTMLAudioElement>(null)
  const playheadRef = React.useRef<HTMLDivElement>(null)
  const playedWaveRef = React.useRef<HTMLImageElement>(null)
  const mounted = React.useRef(false)
  const [playing, setPlaying] = React.useState(false)
  const [pending, setPending] = React.useState(false)
  const [failed, setFailed] = React.useState(false)
  const [currentTime, setCurrentTime] = React.useState(0)
  const durationLabel = durationSeconds == null ? '--:--' : `${durationSeconds.toFixed(1)}s`

  React.useEffect(() => {
    mounted.current = true
    const audio = audioRef.current
    if (!audio) return () => { mounted.current = false }
    let frame = 0

    // 同一播放比例同步竖线与已播放图层裁剪，避免深浅分界错位；元数据不覆盖接口时长，尚无有效时长时停在起点。
    function syncProgress() {
      const duration = audio!.duration
      const progress = Number.isFinite(duration) && duration > 0 ? Math.min(1, Math.max(0, audio!.currentTime / duration)) : 0
      if (playheadRef.current) playheadRef.current.style.left = `${progress * 100}%`
      if (playedWaveRef.current) playedWaveRef.current.style.clipPath = `inset(0 ${100 - progress * 100}% 0 0)`
    }

    // 逐帧只更新进度展示，不触发 React 或画布 Store 的逐帧更新。
    function animateProgress() {
      syncProgress()
      frame = requestAnimationFrame(animateProgress)
    }

    // 只有媒体真正开始播放才启动刷新，重复 playing 事件不会累积动画循环。
    function startProgress() {
      cancelAnimationFrame(frame)
      animateProgress()
    }

    // 暂停、缓冲、结束或失败时停止循环，并保留媒体实际停留的位置。
    function stopProgress() {
      cancelAnimationFrame(frame)
      syncProgress()
    }

    const syncEvents = ['timeupdate', 'durationchange', 'loadedmetadata', 'seeked']
    const stopEvents = ['pause', 'waiting', 'ended', 'error', 'emptied']
    syncEvents.forEach(event => audio.addEventListener(event, syncProgress))
    stopEvents.forEach(event => audio.addEventListener(event, stopProgress))
    audio.addEventListener('playing', startProgress)
    return () => {
      mounted.current = false
      cancelAnimationFrame(frame)
      syncEvents.forEach(event => audio.removeEventListener(event, syncProgress))
      stopEvents.forEach(event => audio.removeEventListener(event, stopProgress))
      audio.removeEventListener('playing', startProgress)
      audio.pause()
    }
  }, [])

  // 用户主动播放或暂停，媒体失败允许再次尝试；卸载后的 Promise 不更新组件状态。
  async function togglePlayback() {
    const audio = audioRef.current
    if (!audio || pending) return
    if (!audio.paused) { audio.pause(); return }
    setPending(true)
    setFailed(false)
    try {
      if (audio.error) audio.load()
      if (audio.ended) audio.currentTime = 0
      await audio.play()
    } catch {
      if (mounted.current) setFailed(true)
    } finally {
      if (mounted.current) setPending(false)
    }
  }

  return <div className="audio-node-player flex min-h-0 min-w-0 flex-1 flex-col justify-center gap-3" role="group" aria-label={title ? `${title} 音频播放` : '音频播放'}>
    <audio ref={audioRef} src={url} preload="none" className="hidden"
      onTimeUpdate={event => setCurrentTime(event.currentTarget.currentTime)}
      onPlaying={() => { setPlaying(true); setPending(false); setFailed(false) }}
      onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)}
      onError={() => { setPlaying(false); setPending(false); setFailed(true) }} />
    <div className="flex min-h-0 flex-1 items-center">
      {/* 淡紫底板沿用音波色相并向外扩展，不挤压原音波尺寸；圆头竖线独立表示进度，整个区域仍允许选择与拖动节点。 */}
      <div className="relative h-20 max-h-full w-full">
        <div aria-hidden="true" className="audio-node-wave-background pointer-events-none absolute -inset-x-3 -inset-y-2 rounded-xl bg-[#9270ff]/10" />
        <img src={`${import.meta.env.BASE_URL}canvas-audio-wave.svg`} alt="" aria-hidden="true" draggable={false}
          className="audio-node-waveform pointer-events-none relative h-20 max-h-full w-full select-none object-fill opacity-50" />
        {/* 两层复用相同音波和完整尺寸，只裁剪已播放层，防止缩放图形导致竖条错位。 */}
        <img ref={playedWaveRef} src={`${import.meta.env.BASE_URL}canvas-audio-wave.svg`} alt="" aria-hidden="true" draggable={false}
          style={{ clipPath: 'inset(0 100% 0 0)' }}
          className="audio-node-waveform-played pointer-events-none absolute inset-0 h-full w-full select-none object-fill" />
        <div ref={playheadRef} aria-hidden="true" style={{ left: '0%' }}
          className="audio-node-playhead pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 rounded-full bg-destructive" />
      </div>
    </div>
    <div className="audio-node-controls grid min-w-0 grid-cols-[1fr_auto_1fr] items-center gap-2">
      <span className="min-w-0 truncate text-left text-xs tabular-nums text-muted-foreground" aria-label={`已播放时长 ${formatTime(currentTime)}`}>{formatTime(currentTime)}</span>
      {/* 只读画布仅恢复播放按钮热区，不恢复节点选择、拖动等编辑操作。 */}
      <div className="audio-node-play-control nodrag nopan nowheel pointer-events-auto shrink-0"
        onPointerDownCapture={onRequestSelect} onMouseDownCapture={stopNodeContentModifierEvent} onClick={stopNodeContentModifierEvent}
        onKeyDown={handleControlKey} onKeyUp={handleControlKey}>
        <Button type="button" variant="ghost" size="icon-sm" loading={pending} onClick={() => void togglePlayback()}
          aria-label={failed ? '重试播放音频' : playing ? '暂停音频' : '播放音频'} title={failed ? '重试播放音频' : playing ? '暂停' : '播放'}>
          {!pending && (playing ? <IconPlayerPauseFilled size={16} aria-hidden /> : <IconPlayerPlayFilled size={16} aria-hidden />)}
        </Button>
      </div>
      <span className="min-w-0 truncate text-right text-xs tabular-nums text-muted-foreground" aria-label={`总时长 ${durationLabel}`}>{durationLabel}</span>
    </div>
    {failed && <span role="status" className="text-xs text-destructive">音频加载失败，点击播放按钮重试</span>}
  </div>
}
