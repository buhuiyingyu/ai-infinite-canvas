import React from 'react'
import { fetchProxiedVideoArrayBuffer } from '@/api/assets'
import { uploadMediaFile } from '@/lib/assets/mediaUploadService'
import { VIDEO_CLIP_UPLOAD_POLICY } from '@/lib/assets/mediaUploadPolicies'
import { toast } from '@/components/toast'
import { useUIStore } from '@/stores/uiStore'
import { useFFmpegTrim } from './webcut/useFFmpegTrim'
import { WebCutVideoEditModal } from './WebCutVideoEditModal'

// 根据全局弹窗执行视频裁剪，仅在新上传接口返回最终资源后应用结果。
export function WebCutVideoEditModalHost() {
  const { open, payload } = useUIStore((s) => s.webcutVideoEditModal)
  const close = useUIStore((s) => s.closeWebCutVideoEditModal)
  const trim = useFFmpegTrim()

  const [busy, setBusy] = React.useState(false)
  const [busyLabel, setBusyLabel] = React.useState<string | null>(null)
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (!open) {
      setBusy(false)
      setBusyLabel(null)
      setErrorMessage(null)
    }
  }, [open])

  React.useEffect(() => {
    if (typeof document === 'undefined') return
    if (open) {
      document.body.setAttribute('data-webcut-modal-open', 'true')
    } else {
      document.body.removeAttribute('data-webcut-modal-open')
    }
    return () => {
      document.body.removeAttribute('data-webcut-modal-open')
    }
  }, [open])

  const handleCancel = React.useCallback(() => {
    if (busy) return
    payload?.onClose?.()
    close()
  }, [busy, close, payload])

  // 剪辑文件通过统一媒体预检与上传，接口失败保留弹窗错误，不回写本地视频。
  const handleApply = React.useCallback(
    async (range: { start: number; end: number }) => {
      if (!payload) return
      if (busy) return

      setErrorMessage(null)

      try {
        setBusy(true)
        setBusyLabel('正在加载原视频…')
        const sourceBuffer = await fetchProxiedVideoArrayBuffer(payload.videoUrl)

        setBusyLabel('正在剪辑(首次会下载 ffmpeg-core ~30MB)…')
        const outBlob = await trim.run({ source: sourceBuffer, start: range.start, end: range.end })

        setBusyLabel('正在上传剪辑结果…')
        const filename = `${payload.videoTitle}.trim.mp4`
        const file = new File([outBlob], filename, { type: 'video/mp4' })
        const asset = await uploadMediaFile(file, { policy: VIDEO_CLIP_UPLOAD_POLICY, context: { is_canva: false } })
        await payload.onApply({ assetId: asset.assetId })
        toast('已应用剪辑结果', 'success')
        payload?.onClose?.()
        close()
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : '剪辑失败'
        setErrorMessage(msg)
        toast(msg, 'error')
      } finally {
        setBusy(false)
        setBusyLabel(null)
      }
    },
    [busy, close, payload, trim],
  )

  if (!open || !payload) return null

  return (
    <WebCutVideoEditModal
      opened={open}
      videoUrl={payload.videoUrl}
      videoTitle={payload.videoTitle ?? null}
      busy={busy}
      busyLabel={busyLabel}
      errorMessage={errorMessage}
      onApply={handleApply}
      onCancel={handleCancel}
    />
  )
}
