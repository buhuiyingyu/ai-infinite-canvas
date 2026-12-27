// 验证 Entity 裁剪插件所用的默认选区、比例切换和原图像素取整。
import { describe, expect, it } from 'vitest'
import { changeCropRatio, initialCrop, toPixelCrop } from './entityCropGeometry'

describe('Entity 主图裁剪框', () => {
  it('按分类默认画幅在原图内居中', () => {
    const image = { width: 160, height: 90 }
    const crop = initialCrop(image, '9:16')
    expect(crop.width / crop.height).toBeCloseTo(9 / 16)
    expect(crop.y).toBe(0)
    expect(initialCrop(image, 'free')).toEqual({ x: 0, y: 0, width: 160, height: 90 })
  })

  it('比例切换保留选区中心并限制在图片内', () => {
    const image = { width: 160, height: 90 }
    const original = initialCrop(image, '9:16')
    const square = changeCropRatio(original, image, '1:1')
    expect(square.width).toBeCloseTo(square.height)
    expect(square.x).toBeGreaterThanOrEqual(0)
    expect(square.y).toBeGreaterThanOrEqual(0)
    expect(square.x + square.width).toBeLessThanOrEqual(image.width)
    expect(square.y + square.height).toBeLessThanOrEqual(image.height)
    expect(changeCropRatio(square, image, 'free')).toBe(square)
  })

  it('导出整数像素区域且不越出原图', () => {
    expect(toPixelCrop({ x: 2.4, y: 1.1, width: 7.7, height: 5.2 }, { width: 10, height: 10 }))
      .toEqual({ x: 2, y: 1, width: 8, height: 5 })
    expect(toPixelCrop(initialCrop({ width: 90, height: 160 }, '16:9'), { width: 90, height: 160 }))
      .toEqual({ x: 0, y: 55, width: 90, height: 51 })
  })
})
