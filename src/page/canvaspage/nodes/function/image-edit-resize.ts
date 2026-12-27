import { projectCanvasResourceNodes } from '../../import/canvasResourceNodes'
import { uploadEditedCanvas } from './image-edit-canvas'
import { isRemoteUrl } from '@/page/canvaspage/nodes/taskNode/utils'
import React from 'react'

export type UseExportResizedImageOptions = {
  activeBaseImageUrl: string
  loadImageElement: (url: string) => Promise<HTMLImageElement>
  selectedSizeDimensions: { width: number; height: number; label: string }
}

// 导出并校验服务端画布节点；裁剪仅使用图像像素进行绘制。
export function useExportResizedImage(bindings: UseExportResizedImageOptions) {
  const { activeBaseImageUrl, loadImageElement, selectedSizeDimensions } = bindings
  return React.useCallback(async () => {
    if (!isRemoteUrl(activeBaseImageUrl)) {
      throw new Error('请先上传主图到可访问的链接，再进行尺寸调整')
    }
    const image = await loadImageElement(activeBaseImageUrl)
    const canvas = document.createElement('canvas')
    canvas.width = selectedSizeDimensions.width
    canvas.height = selectedSizeDimensions.height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas 初始化失败')
    const scale = Math.max(
      canvas.width / Math.max(1, image.naturalWidth),
      canvas.height / Math.max(1, image.naturalHeight),
    )
    const sourceWidth = Math.max(1, Math.round(canvas.width / scale))
    const sourceHeight = Math.max(1, Math.round(canvas.height / scale))
    const sx = Math.max(0, Math.round((image.naturalWidth - sourceWidth) / 2))
    const sy = Math.max(0, Math.round((image.naturalHeight - sourceHeight) / 2))
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(
      image,
      sx,
      sy,
      Math.min(sourceWidth, image.naturalWidth - sx),
      Math.min(sourceHeight, image.naturalHeight - sy),
      0,
      0,
      canvas.width,
      canvas.height,
    )
    const media = await uploadEditedCanvas(canvas, `image-resize-${selectedSizeDimensions.label}.png`, '导出尺寸调整图片失败', true)
    const graph = media.canvasGraph as { nodes?: unknown[] } | undefined
    const nodes = projectCanvasResourceNodes(graph?.nodes ?? [], [])
    if (nodes.length !== 1 || nodes[0].data.kind !== 'image') throw new Error('尺寸编辑返回的画布节点无效')
    return nodes[0]
  }, [activeBaseImageUrl, loadImageElement, selectedSizeDimensions.label, selectedSizeDimensions.width, selectedSizeDimensions.height])
}
