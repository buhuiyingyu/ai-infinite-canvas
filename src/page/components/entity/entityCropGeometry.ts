// 为 Entity 裁剪插件计算默认选区、比例切换和导出的原图像素区域。
export type CropSize = { width: number; height: number }
export type CropRect = CropSize & { x: number; y: number }
export type CropRatio = '16:9' | '4:3' | '1:1' | '3:4' | '9:16' | 'free'

export const CROP_RATIOS: Record<Exclude<CropRatio, 'free'>, number> = {
  '16:9': 16 / 9,
  '4:3': 4 / 3,
  '1:1': 1,
  '3:4': 3 / 4,
  '9:16': 9 / 16,
}

// 首次打开时使用原图内最大的居中画幅；自由裁剪直接选中整张图。
export function initialCrop(image: CropSize, ratio: CropRatio): CropRect {
  if (ratio === 'free') return { x: 0, y: 0, ...image }
  const aspect = CROP_RATIOS[ratio]
  const width = Math.min(image.width, image.height * aspect)
  const height = width / aspect
  return { x: (image.width - width) / 2, y: (image.height - height) / 2, width, height }
}

// 切换比例时尽量保持已选主体的中心和范围，超出原图边界时平移裁剪框。
export function changeCropRatio(rect: CropRect, image: CropSize, ratio: CropRatio): CropRect {
  if (ratio === 'free') return rect
  const aspect = CROP_RATIOS[ratio]
  const width = Math.min(image.width, image.height * aspect, Math.max(rect.width, rect.height * aspect))
  const height = width / aspect
  return {
    x: Math.max(0, Math.min(image.width - width, rect.x + rect.width / 2 - width / 2)),
    y: Math.max(0, Math.min(image.height - height, rect.y + rect.height / 2 - height / 2)),
    width,
    height,
  }
}

// Canvas 使用整数像素边界，取整后仍需限制在原图内。
export function toPixelCrop(rect: CropRect, image: CropSize): CropRect {
  const x = Math.round(rect.x)
  const y = Math.round(rect.y)
  return {
    x, y,
    width: Math.max(1, Math.min(image.width - x, Math.round(rect.width))),
    height: Math.max(1, Math.min(image.height - y, Math.round(rect.height))),
  }
}
