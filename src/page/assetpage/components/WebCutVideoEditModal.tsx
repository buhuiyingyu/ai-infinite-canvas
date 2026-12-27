import { DialogPanel as Modal } from '@/components/ui/dialog-panel'
import { IconLoader2 as Loader } from '@tabler/icons-react'
import { Slider as RangeSlider } from '@/components/ui/slider'
import { Alert, AlertDescription as UiAlertDescription } from '@/components/ui/alert'
import { Button as ActionIcon, Button } from '@/components/AppButton'
import React from 'react'

import { IconX } from '@tabler/icons-react'

export type WebCutVideoEditModalProps = {
  opened: boolean
  videoUrl: string
  videoTitle?: string | null
  busy: boolean
  busyLabel?: string | null
  errorMessage?: string | null
  onApply: (range: { start: number; end: number }) => void
  onCancel: () => void
}

function fmtTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const total = Math.floor(seconds)
  const mm = Math.floor(total / 60)
  const ss = total % 60
  return `${mm}:${ss.toString().padStart(2, '0')}`
}

// 展示视频裁剪对话框并收集裁剪区间。
export function WebCutVideoEditModal(props: WebCutVideoEditModalProps) {
  const { opened, videoUrl, videoTitle, busy, busyLabel, errorMessage, onApply, onCancel } = props
  const videoRef = React.useRef<HTMLVideoElement>(null)
  const [duration, setDuration] = React.useState(0)
  const [range, setRange] = React.useState<[number, number]>([0, 0])
  const rangeRef = React.useRef<[number, number]>([0, 0])
  const [videoError, setVideoError] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (!opened) {
      setDuration(0)
      setRange([0, 0])
      rangeRef.current = [0, 0]
      setVideoError(null)
    }
  }, [opened])

  const handleLoadedMetadata = React.useCallback(() => {
    const d = videoRef.current?.duration ?? 0
    if (!Number.isFinite(d) || d <= 0) {
      setVideoError('无法读取视频时长（duration 不可用）')
      return
    }
    setDuration(d)
    const initial: [number, number] = [0, Number(d.toFixed(2))]
    setRange(initial)
    rangeRef.current = initial
  }, [])

  const handleVideoError = React.useCallback(() => {
    setVideoError('视频加载失败：网络错误或浏览器无法解码该视频')
  }, [])

  const handleRangeChange = React.useCallback((v: [number, number]) => {
    const prev = rangeRef.current
    const next: [number, number] = [v[0], v[1]]
    rangeRef.current = next
    setRange(next)
    const video = videoRef.current
    if (!video || !Number.isFinite(video.duration) || video.duration <= 0) return
    const startMoved = Math.abs(next[0] - prev[0]) > 1e-3
    const endMoved = Math.abs(next[1] - prev[1]) > 1e-3
    const seekTo = startMoved ? next[0] : endMoved ? next[1] : null
    if (seekTo == null) return
    if (!video.paused) {
      try { video.pause() } catch { /* ignore */ }
    }
    try { video.currentTime = seekTo } catch { /* ignore */ }
  }, [])

  const canApply = !busy && duration > 0 && range[1] > range[0] && !videoError
  const clipDuration = Math.max(0, range[1] - range[0])

  if (!opened) return null

  return (
    <Modal aria-label="剪辑视频" open={opened} onOpenChange={(open) => { if (!open) (onCancel)(); }}  showCloseButton={false}  className="bg-[var(--background)] overflow-hidden"><div className="flex items-center justify-between text-foreground px-4 py-3"><span className="text-sm text-muted-foreground">剪辑视频{videoTitle ? `:${videoTitle}` : ''}</span><ActionIcon variant="ghost" onClick={onCancel} disabled={busy} title="关闭" size="icon" ><IconX  size={18} /></ActionIcon></div><div className="flex-1 min-h-0 flex items-center justify-center px-6"><video ref={videoRef} src={videoUrl} controls onLoadedMetadata={handleLoadedMetadata} onError={handleVideoError} className="max-w-full max-h-full bg-black" /></div><div className="flex flex-col gap-3 bg-background text-foreground border-t px-6 pt-4 pb-5">{(videoError || errorMessage) && (
          <Alert  ><UiAlertDescription>{videoError || errorMessage}</UiAlertDescription></Alert>
        )}<div className="flex flex-wrap items-center gap-3 justify-between"><span className="text-sm text-muted-foreground">起始 {fmtTime(range[0])}</span><span className="text-sm text-primary">片段 {fmtTime(clipDuration)}</span><span className="text-sm text-muted-foreground">结束 {fmtTime(range[1])}/ 时长 {fmtTime(duration)}</span></div><RangeSlider min={0} max={Math.max(duration, 0.1)} step={0.1} value={range} onValueChange={(values) => (handleRangeChange)(values as [number, number])} disabled={busy || duration === 0 || !!videoError}   /><div className="flex flex-wrap items-center justify-end gap-2">{busy && (
            <div className="flex flex-wrap items-center gap-1.5"><Loader size={16} className="animate-spin" aria-label="加载中" /><span className="text-xs text-muted-foreground">{busyLabel || '处理中…'}</span></div>
          )}<Button variant="ghost" onClick={onCancel} disabled={busy} >取消
          </Button><Button onClick={() => onApply({ start: range[0], end: range[1] })} disabled={!canApply} loading={busy} >应用
          </Button></div></div></Modal>
  )
}
