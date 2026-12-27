// 为创作档案提供静态音波图片、播放时长与播放暂停控制，不改变外层卡片尺寸。
import React from 'react'
import { IconPlayerPauseFilled, IconPlayerPlayFilled } from '@tabler/icons-react'
import { Button } from '@/components/AppButton'
import { toast } from '@/components/toast'

// 仅接受有限非负秒数；未知时长保留空值，不将未知或直播时长显示为零。
function validSeconds(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null
}

// 以累计分钟和秒展示时间，向下取整以避免尚未播放完就显示下一秒。
function formatTime(value: number | null): string {
  if (value === null) return '--:--'
  const seconds = Math.floor(value)
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}

// 展示白底紫色音波与播放控件；按钮状态以原生媒体事件为准，切换资源或卸载时停止旧音频。
export default function ArchiveAudioPlayer({ url, duration }: { url?: string | null; duration?: number | null }) {
  const audioRef = React.useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = React.useState(false)
  const [pending, setPending] = React.useState(false)
  const [currentTime, setCurrentTime] = React.useState(0)
  const [mediaDuration, setMediaDuration] = React.useState<number | null>(null)
  const [failed, setFailed] = React.useState(false)
  const total = mediaDuration ?? validSeconds(duration)

  React.useEffect(() => {
    const audio = audioRef.current
    return () => { audio?.pause() }
  }, [])

  // 播放请求未结束时禁止重复提交；卸载后的 Promise 不再修改状态或弹出错误。
  const togglePlayback = async () => {
    const audio = audioRef.current
    if (!audio || pending) return
    if (!audio.paused) { audio.pause(); return }
    setPending(true)
    try {
      if (audio.ended) audio.currentTime = 0
      await audio.play()
    } catch {
      if (audioRef.current === audio) toast('音频播放失败，请稍后重试', 'error')
    } finally {
      if (audioRef.current === audio) setPending(false)
    }
  }

  return <div className="asset-center-panel-card-media archive-audio-player relative bg-white">
    {url && <audio ref={audioRef} src={url} preload="metadata" className="hidden"
      onLoadedMetadata={(event) => setMediaDuration(validSeconds(event.currentTarget.duration))}
      onDurationChange={(event) => setMediaDuration(validSeconds(event.currentTarget.duration))}
      onTimeUpdate={(event) => setCurrentTime(validSeconds(event.currentTarget.currentTime) ?? 0)}
      onPlay={() => { setPlaying(true); setFailed(false) }} onPause={() => setPlaying(false)}
      onEnded={() => setPlaying(false)}
      onError={() => { setPlaying(false); setPending(false); setFailed(true) }} />}
    <div className="archive-audio-player-content">
      <img src={`${import.meta.env.BASE_URL}sound-wave.svg`} alt="" aria-hidden draggable={false} className="archive-audio-waveform object-contain" />
      <div className="archive-audio-controls">
        <span className="truncate" aria-label={`已播放时长 ${formatTime(currentTime)}`} title={formatTime(currentTime)}>{formatTime(currentTime)}</span>
        <Button type="button" variant="ghost" size="icon-sm" loading={pending} disabled={!url || failed}
          // 按钮保留未播放时灰色、播放中紫色的状态反馈，音波始终使用原始紫色。
          className={`bg-transparent text-[#6366f1] shadow-none hover:bg-transparent hover:text-[#6366f1]${playing ? '' : ' grayscale'}`}
          aria-label={failed ? '音频加载失败' : pending ? '音频加载中' : playing ? '暂停创作档案音频' : '播放创作档案音频'}
          title={!url ? '暂无音频地址' : failed ? '音频加载失败' : undefined}
          onClick={(event) => { event.stopPropagation(); void togglePlayback() }}>
          {!pending && (playing ? <IconPlayerPauseFilled size={14} aria-hidden /> : <IconPlayerPlayFilled size={14} aria-hidden />)}
        </Button>
        <span className="truncate text-right" aria-label={`总时长 ${formatTime(total)}`} title={formatTime(total)}>{formatTime(total)}</span>
      </div>
    </div>
  </div>
}
