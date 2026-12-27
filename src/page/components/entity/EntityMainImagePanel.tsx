// 展示主体主图、文件选择及本次上传图片的重新裁剪入口，不负责上传或保存。
import React from 'react'
import { IconCrop, IconInfoCircle, IconPhoto, IconUpload } from '@tabler/icons-react'
import type { EntityAssetRef, EntityType } from '@/api/entity'
import { Button } from '@/components/AppButton'
import { Hint } from '@/components/ui/hint'
import { ENTITY_IMAGE_UPLOAD_POLICY, MEDIA_UPLOAD_MAX_SIZE_BYTES } from '@/lib/assets/mediaUploadPolicies'
import { getMediaUploadAccept } from '@/lib/assets/mediaValidation'
import { getEntityImageUrl, getEntityMainImageAspect } from './entityMedia'

type Props = {
  view: EntityAssetRef | null
  entityType: EntityType
  busy: boolean
  uploading: boolean
  canRecrop: boolean
  onChoose: (file?: File) => void
  onRecrop: () => void
  onPreview: (trigger: HTMLButtonElement) => void
}

// 外层保留 6:5 布局，主图在分类对应的固定比例框内完整展示；有图时允许打开大图。
export default function EntityMainImagePanel({ view, entityType, busy, uploading, canRecrop, onChoose, onRecrop, onPreview }: Props) {
  const mainInputRef = React.useRef<HTMLInputElement>(null)
  const mainAspect = getEntityMainImageAspect(entityType)
  return (
  <section className="relative aspect-[6/5] w-full overflow-hidden rounded-2xl bg-[linear-gradient(150deg,#f3f0ff,#fdeef4)]">
    <div className="absolute top-3 left-3.5 z-10 inline-flex items-center gap-1 rounded-full bg-white/72 px-[11px] py-[5px] text-[11px] leading-[14px] font-medium text-[#8a84a8] backdrop-blur-sm">
      <span>主视图 · {mainAspect.replace('/', ':')}</span>
      <Hint side="bottom" className="w-[278px] max-w-[calc(100vw-2rem)] rounded-[8px] bg-[#2a2a38] px-3 py-[9px] text-[11.5px] leading-normal text-white shadow-[0_8px_22px_#00000038] [&>[data-side]]:bg-[#2a2a38]" content={`主视图建议您上传背景干净、可清晰展示全部主体内容的图片。上传后会进入裁剪，可选自由 / 16:9 / 4:3 / 1:1 / 3:4 / 9:16，默认选中当前分类的推荐比例（角色 9:16，产品与道具及场景 16:9）。图片完整展示，允许补白；最大 ${MEDIA_UPLOAD_MAX_SIZE_BYTES.image / (1024 * 1024)}M。`}><button type="button" aria-label="主视图说明" className="rounded-full text-[#7965ff] focus-visible:outline-2 focus-visible:outline-primary"><IconInfoCircle size={13} aria-hidden /></button></Hint>
    </div>
    {/* 固定比例主图框以白底承接图片留白，外层渐变、标签和操作按钮保持原位置。 */}
    <div className="absolute inset-0">
      <div className="absolute inset-0 flex items-center justify-center">
        {view ? <button type="button" aria-label="放大预览主视图" className={`cursor-zoom-in bg-white focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-[-2px] ${mainAspect === '9/16' ? 'h-full aspect-[9/16]' : 'w-full aspect-video'}`} onClick={(event) => onPreview(event.currentTarget)}>
          <img className="size-full object-contain" src={getEntityImageUrl(view)} alt="主体主视图" draggable={false} />
        </button> : <div className="grid size-full content-center justify-items-center gap-3 text-xs font-medium text-[#b7b2cf]"><IconPhoto size={44} aria-hidden /><span>主图</span></div>}
      </div>
      <input ref={mainInputRef} className="sr-only" type="file" accept={getMediaUploadAccept(ENTITY_IMAGE_UPLOAD_POLICY)} onChange={(event) => { void onChoose(event.currentTarget.files?.[0]); event.currentTarget.value = '' }} />
      <div className="absolute inset-x-4 bottom-4 z-10 flex gap-2">
        {canRecrop && <Button type="button" className="h-8 min-w-0 flex-1 gap-[7px] rounded-[10px] border-0 bg-[#17172a]/82 px-3 text-[12.5px] font-semibold text-white backdrop-blur-sm hover:bg-[#17172a]/92" disabled={busy} onClick={onRecrop}><IconCrop aria-hidden />重新裁剪</Button>}
        <Button type="button" className="h-8 min-w-0 flex-1 gap-[7px] rounded-[10px] border-0 bg-[#17172a]/82 px-3 text-[12.5px] font-semibold text-white backdrop-blur-sm hover:bg-[#17172a]/92" loading={uploading} disabled={busy && !uploading} onClick={() => mainInputRef.current?.click()}>
          {!uploading && <IconUpload aria-hidden />}{canRecrop ? '重新上传' : '上传主图'}
        </Button>
      </div>
    </div>
  </section>
  )
}
