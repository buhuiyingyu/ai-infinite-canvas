import { uploadMediaFile } from '@/lib/assets/mediaUploadService'
import { IMAGE_UPLOAD_POLICY } from '@/lib/assets/mediaUploadPolicies'
import React from 'react'

export const POSE_CANVAS_SIZE = { width: 260, height: 260 }

export function useLoadImageElement() {
  return React.useCallback(async (url: string): Promise<HTMLImageElement> => {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image()
      img.crossOrigin = 'anonymous'
      img.onload = () => resolve(img)
      img.onerror = () => reject(new Error('加载图片失败，无法进行尺寸调整'))
      img.src = url
    })
  }, [])
}

// 将用户编辑的像素导出并上传；仅待落图的结果请求画布结构。
export async function uploadEditedCanvas(canvas: HTMLCanvasElement, filename: string, failureMessage: string, isCanva: boolean) {
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(value => value ? resolve(value) : reject(new Error(failureMessage)), 'image/png')
  })
  return uploadMediaFile(new File([blob], filename, { type: 'image/png' }), { policy: IMAGE_UPLOAD_POLICY, context: { is_canva: isCanva } })
}

// 姿势和遮罩只作为模型引用，上传后使用普通素材的托管地址。
export function useUploadCanvasAsset() {
  return React.useCallback(async (canvas: HTMLCanvasElement, filename: string, failureMessage: string) =>
    (await uploadEditedCanvas(canvas, filename, failureMessage, false)).url, [])
}

export function useContainedImageRect() {
  return React.useCallback((sourceWidth: number, sourceHeight: number) => {
    const scale = Math.min(
      POSE_CANVAS_SIZE.width / Math.max(1, sourceWidth),
      POSE_CANVAS_SIZE.height / Math.max(1, sourceHeight),
    )
    const width = Math.max(1, Math.round(sourceWidth * scale))
    const height = Math.max(1, Math.round(sourceHeight * scale))
    return {
      x: Math.round((POSE_CANVAS_SIZE.width - width) / 2),
      y: Math.round((POSE_CANVAS_SIZE.height - height) / 2),
      width,
      height,
    }
  }, [])
}

export type UseDepthFocusGuideOptions = {
  maskCanvasRef: React.RefObject<HTMLCanvasElement | null>
  maskEnabled: boolean
  maskDirty: boolean
  loadImageElement: (url: string) => Promise<HTMLImageElement>
  activeBaseImageUrl: string
  getContainedImageRect: (sourceWidth: number, sourceHeight: number) => { x: number; y: number; width: number; height: number }
  uploadCanvasAsset: (canvas: HTMLCanvasElement, filename: string, failureMessage: string) => Promise<string>
}

export function useDepthFocusGuide(bindings: UseDepthFocusGuideOptions) {
  const { maskCanvasRef, maskEnabled, maskDirty, loadImageElement, activeBaseImageUrl, getContainedImageRect, uploadCanvasAsset } = bindings
  return React.useCallback(async (): Promise<string | null> => {
    const maskCanvas = maskCanvasRef.current
    if (!maskEnabled || !maskDirty || !maskCanvas) return null
    const image = await loadImageElement(activeBaseImageUrl)
    const guideCanvas = document.createElement('canvas')
    guideCanvas.width = Math.max(1, image.naturalWidth)
    guideCanvas.height = Math.max(1, image.naturalHeight)
    const guideCtx = guideCanvas.getContext('2d')
    if (!guideCtx) throw new Error('Canvas 初始化失败')

    const scaledMaskCanvas = document.createElement('canvas')
    scaledMaskCanvas.width = guideCanvas.width
    scaledMaskCanvas.height = guideCanvas.height
    const scaledMaskCtx = scaledMaskCanvas.getContext('2d')
    if (!scaledMaskCtx) throw new Error('Canvas 初始化失败')

    const previewRect = getContainedImageRect(image.naturalWidth, image.naturalHeight)
    scaledMaskCtx.imageSmoothingEnabled = true
    scaledMaskCtx.imageSmoothingQuality = 'high'
    scaledMaskCtx.drawImage(
      maskCanvas,
      previewRect.x,
      previewRect.y,
      previewRect.width,
      previewRect.height,
      0,
      0,
      guideCanvas.width,
      guideCanvas.height,
    )

    const dimCanvas = document.createElement('canvas')
    dimCanvas.width = guideCanvas.width
    dimCanvas.height = guideCanvas.height
    const dimCtx = dimCanvas.getContext('2d')
    if (!dimCtx) throw new Error('Canvas 初始化失败')
    dimCtx.fillStyle = 'rgba(4,10,20,0.42)'
    dimCtx.fillRect(0, 0, dimCanvas.width, dimCanvas.height)
    dimCtx.globalCompositeOperation = 'destination-out'
    dimCtx.drawImage(scaledMaskCanvas, 0, 0)

    guideCtx.drawImage(image, 0, 0, guideCanvas.width, guideCanvas.height)
    guideCtx.drawImage(dimCanvas, 0, 0)
    guideCtx.save()
    guideCtx.globalAlpha = 0.96
    guideCtx.drawImage(scaledMaskCanvas, 0, 0)
    guideCtx.restore()

    return await uploadCanvasAsset(guideCanvas, 'depth-focus-guide.png', '生成局部编辑引导图失败')
  }, [activeBaseImageUrl, getContainedImageRect, loadImageElement, maskDirty, maskEnabled, uploadCanvasAsset])
}
