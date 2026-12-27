// 处理主体图片展示字段与主视图裁剪；上传校验统一使用公共媒体能力。
import type { EntityAssetRef, EntityGeneratedMultiView, EntityType } from '@/api/entity'
import type { CropRect } from './entityCropGeometry'

// 主视图展示框按主体分类固定比例，图片内容仍由 object-contain 完整适配。
export function getEntityMainImageAspect(entityType: EntityType): '9/16' | '16/9' {
  return entityType === 'character' ? '9/16' : '16/9'
}

// 返回主体资产优先可在浏览器访问的缩略图地址。
export function getEntityImageUrl(view?: Partial<EntityAssetRef> | EntityGeneratedMultiView | null): string {
  if (!view) return ''
  const detail = 'asset_detail' in view ? view.asset_detail : undefined
  return view.thumbnail_http_url || detail?.thumbnail_http_url || view.http_url || detail?.http_url || view.url || detail?.url || ''
}

// 大图优先使用可访问的原图地址；原图地址未提供时沿用当前视图的展示地址。
export function getEntityPreviewUrl(view: EntityAssetRef | EntityGeneratedMultiView): string {
  const detail = 'asset_detail' in view ? view.asset_detail : undefined
  return view.http_url || detail?.http_url || getEntityImageUrl(view)
}

// 将生成服务可能嵌套在 asset_detail 中的资源字段整理成保存协议。
export function generatedViewToAssetRef(view: EntityGeneratedMultiView): EntityAssetRef | null {
  const detail = view.asset_detail
  const assetId = view.asset_id || detail?.asset_id
  const url = view.url || detail?.url || view.http_url || detail?.http_url
  const width = view.width ?? detail?.width
  const height = view.height ?? detail?.height
  if (!assetId || !url || !width || !height) return null
  return {
    asset_id: assetId, url, width, height,
    http_url: view.http_url ?? detail?.http_url ?? null,
    thumbnail_url: view.thumbnail_url ?? detail?.thumbnail_url ?? null,
    thumbnail_http_url: view.thumbnail_http_url ?? detail?.thumbnail_http_url ?? null,
  }
}

// 将裁剪框的原图像素区域写成可上传 File；GIF 裁剪后的单帧使用 PNG。
export async function cropEntityImage(file: File, area: CropRect): Promise<File> {
  const objectUrl = URL.createObjectURL(file)
  try {
    const image = new Image()
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error('图片无法解码'))
      image.src = objectUrl
    })
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(area.width))
    canvas.height = Math.max(1, Math.round(area.height))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('浏览器无法裁剪图片')
    context.drawImage(image, area.x, area.y, area.width, area.height, 0, 0, canvas.width, canvas.height)
    const mime = file.type === 'image/jpeg' || file.type === 'image/webp' ? file.type : 'image/png'
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((value) => value ? resolve(value) : reject(new Error('图片裁剪失败')), mime, 0.92)
    })
    const extension = mime === 'image/jpeg' ? 'jpg' : mime === 'image/webp' ? 'webp' : 'png'
    return new File([blob], `${file.name.replace(/\.[^.]+$/, '')}.${extension}`, { type: mime })
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}
