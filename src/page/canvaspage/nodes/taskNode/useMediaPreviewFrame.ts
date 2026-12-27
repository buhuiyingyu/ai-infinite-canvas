// 保留图片和视频封面的加载高度，解码就绪后按完整画面淡入；测量与动画仅属于浏览器展示。
import { useLayoutEffect, useRef, useState } from 'react'
import { CANVAS_MEDIA_READY_EVENT } from '../../canvasNodeFocus'

type PreviewFrameOptions = {
  src: string | null | undefined
  resultId: string | null | undefined
  fixedFrame: boolean
  placeholderHeight: number
}
type PreviewState = { key: string; state: 'pending' | 'ready' | 'error' }

// 隔离结果加载回调，解码并完成预览切换后通知所属画布检查可见性，不回填素材尺寸。
export function useMediaPreviewFrame({ src, resultId, fixedFrame, placeholderHeight }: PreviewFrameOptions) {
  const frameRef = useRef<HTMLDivElement>(null)
  const imageRef = useRef<HTMLImageElement>(null)
  const lastHeight = useRef<number | null>(null)
  const previewKey = JSON.stringify([resultId, src])
  const [preview, setPreview] = useState<PreviewState>({ key: previewKey, state: 'pending' })
  // 在提交 DOM 前重置这一轮加载；A→B→A 时也必须等待新挂载的 A，不能沿用第一次的 ready。
  if (preview.key !== previewKey) setPreview({ key: previewKey, state: 'pending' })
  const ready = preview.key === previewKey && preview.state === 'ready'
  const failed = preview.key === previewKey && preview.state === 'error'
  const pending = Boolean(src) && !ready && !failed
  const locked = fixedFrame || !ready
  const frameHeight = locked ? fixedFrame ? placeholderHeight : lastHeight.current ?? placeholderHeight : undefined

  useLayoutEffect(() => {
    const frame = frameRef.current
    if (!frame) return
    // offsetHeight 与 borderBoxSize 均不受画布 transform 缩放影响，不能使用屏幕外接矩形。
    if (frame.offsetHeight > 0) lastHeight.current = frame.offsetHeight
    const observer = new ResizeObserver(entries => {
      const height = entries[0].borderBoxSize[0]?.blockSize ?? frame.offsetHeight
      if (height > 0) lastHeight.current = height
    })
    observer.observe(frame)
    return () => observer.disconnect()
  }, [])

  useLayoutEffect(() => {
    const frame = frameRef.current
    if (locked || !frame) return
    // 只在最终布局通知一次，避免过渡中逐帧重算镜头；无动画也要覆盖缓存命中和减少动态效果。
    const notifyReady = () => { frame.dispatchEvent(new Event(CANVAS_MEDIA_READY_EVENT, { bubbles: true })) }
    // 画幅变化时直接按新比例排版，只过渡透明度，避免在旧高度内截断或补边。
    if (!frame.animate || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      notifyReady()
      return
    }
    const animation = frame.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' })
    animation.onfinish = notifyReady
    // 切换结果、重新生成及卸载立即取消旧动画，防止旧帧误触发视口定位。
    return () => { animation.onfinish = null; animation.cancel() }
  }, [locked, previewKey])

  useLayoutEffect(() => {
    const image = imageRef.current
    if (!src || !image) return
    let active = true
    // 新结果、卸载及 StrictMode 清理后，旧资源的事件和解码 Promise 都不能更新当前预览。
    const fail = () => {
      if (active && imageRef.current === image) setPreview({ key: previewKey, state: 'error' })
    }
    // load 之后仍等待解码完成，避免解除固定框时图片尚不能绘制；缓存命中走同一入口。
    const complete = () => {
      void image.decode().then(() => {
        if (active && imageRef.current === image) setPreview({ key: previewKey, state: 'ready' })
      }, fail)
    }
    image.addEventListener('load', complete)
    image.addEventListener('error', fail)
    if (image.complete) complete()
    return () => {
      active = false
      image.removeEventListener('load', complete)
      image.removeEventListener('error', fail)
    }
  }, [previewKey, src])

  return { frameRef, imageRef, previewKey, frameHeight, locked, pending, failed }
}
