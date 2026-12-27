// 共用 Entity 主图与衍生图展示，供画布和会话预览读取原始结果字段。
import { FaceAuditIcon } from '@/page/components/FaceAuditIcon'
import { readAssetRegistered } from '@/lib/assets/assetRegistrationFields'
import type { CanvasEntityImage } from '../canvasContent'
import { useState } from 'react'
import { IconLoader2 } from '@tabler/icons-react'

// 保留原预览的加载与失败反馈；失败只显示提示，不替换地址或回写结果。
function EntityPreviewImage({ url, alt }: { url: string; alt: string }) {
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  return <>
    {state === 'loading' && <span role="status" aria-label="素材预览加载中" className="pointer-events-none absolute inset-0 grid place-items-center">
      <IconLoader2 size={20} className="animate-spin motion-reduce:animate-none" />
    </span>}
    {state === 'failed' && <span className="absolute inset-0 grid place-items-center p-2 text-xs text-muted-foreground">暂时无法预览该素材</span>}
    <img src={url} alt={alt} draggable={false} hidden={state === 'failed'} onLoad={() => setState('ready')} onError={() => setState('failed')}
      className="absolute inset-0 size-full object-contain object-center" />
  </>
}

// 仅展示主体图片，不提供点击放大入口；保留悬浮展示的加载反馈、审核图标及角色主图 9:16 比例。
export function EntityImages({ images, name, functionType, preview = false }: {
  images: CanvasEntityImage[]
  name: string
  functionType?: string | null
  preview?: boolean
}) {
  const isCharacter = functionType === 'role' || functionType === 'character'
  const hasMain = images.some(image => image.type === 'main')
  const columns = isCharacter && hasMain ? 'grid-cols-[minmax(0,81fr)_minmax(0,256fr)]' : 'grid-cols-2'
  const singleWidth = isCharacter && hasMain ? 'w-[calc((100%_-_12px)*81/337)]' : 'w-[calc((100%_-_12px)/2)]'
  return <div data-entity-views className={`grid items-start gap-3 ${images.length > 1 ? columns : 'grid-cols-1'}`}>
    {images.map(result => {
      const main = result.type === 'main'
      const label = main ? '主图' : '衍生图'
      const imageUrl = preview ? result.http_url : result.thumbnail_url
      const className = `relative block shrink-0 overflow-hidden rounded-md ${main && isCharacter ? 'aspect-[9/16]' : 'aspect-video'} ${main ? 'bg-white' : ''} ${images.length === 1 ? `mx-auto ${singleWidth}` : 'w-full'}`
      const image = <>
        {imageUrl ? preview ? <EntityPreviewImage key={imageUrl} url={imageUrl} alt={`${name}${label}`} />
          : <img src={imageUrl} draggable={false} alt={`${name}${label}`} className="absolute inset-0 size-full object-contain object-center" />
          : <span className="absolute inset-0 flex size-full items-center justify-center text-xs text-muted-foreground">{preview ? '暂无预览图' : '暂无缩略图'}</span>}
        {readAssetRegistered(result) === true && <FaceAuditIcon size={preview ? 16 : 24} aria-label="人脸审核通过" className="absolute right-1 top-1 text-primary" />}
      </>
      return <div key={result.type} className={className}>{image}</div>
    })}
  </div>
}
