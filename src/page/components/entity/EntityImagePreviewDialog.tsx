// 在主体编辑器上层按视图固定比例展示原图，并用同尺寸骨架覆盖图片加载阶段。
import React from 'react'
import { IconLoader2 } from '@tabler/icons-react'
import { DialogPanel } from '@/components/ui/dialog-panel'

type Props = {
  url: string
  title: string
  aspect: '9/16' | '16/9'
  onClose: () => void
}

// 骨架和图片共用固定比例框，加载中显示可见反馈，失败时结束骨架并提示。
export default function EntityImagePreviewDialog({ url, title, aspect, onClose }: Props) {
  const [imageState, setImageState] = React.useState<'loading' | 'ready' | 'failed'>('loading')
  const aspectValue = aspect === '9/16' ? 9 / 16 : 16 / 9
  return <DialogPanel open onOpenChange={(open) => { if (!open) onClose() }} title={title} className="sm:max-w-[min(960px,calc(100vw-2rem))]">
    <div data-testid="entity-image-preview-frame" className="relative mx-auto overflow-hidden rounded-lg bg-muted" style={{ width: `min(calc((100dvh - 9rem) * ${aspectValue}), calc(100vw - 4rem), 928px)`, aspectRatio: aspectValue }}>
      {imageState === 'loading' && <div role="status" className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-[#6d5cf0]">
        {/* 背景保持骨架脉冲，图标与文案保持清晰可读。 */}
        <span aria-hidden className="absolute inset-0 bg-violet-100/70 motion-safe:animate-pulse" />
        <IconLoader2 size={24} className="relative animate-spin motion-reduce:animate-none" aria-hidden />
        <span className="relative text-sm font-medium">图片加载中…</span>
      </div>}
      {imageState === 'failed' && <div role="alert" className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">图片预览失败</div>}
      <img src={url} alt={title} draggable={false} onLoad={() => setImageState('ready')} onError={() => setImageState('failed')} className={`size-full object-contain ${imageState === 'ready' ? '' : 'opacity-0'}`} />
    </div>
  </DialogPanel>
}
