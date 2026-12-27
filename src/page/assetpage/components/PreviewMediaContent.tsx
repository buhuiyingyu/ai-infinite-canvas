// 承载弹窗媒体展示与加载反馈，关闭或切换媒体时卸载播放器并释放图片资源订阅。
import { useState } from 'react'
import { IconLoader2, IconMusic, IconPhotoOff } from '@tabler/icons-react'
import { useImageResource } from '@/lib/resources'
import type { MediaPreview } from './previewMedia'

// 在透明容器内等比展示媒体，为关闭和底部下载预留视口空间；反馈使用系统浅色遮罩上的文字色。
export function PreviewMediaContent({ preview }: { preview: MediaPreview }) {
  const { kind, url, name } = preview
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const resource = useImageResource({
    url: kind === 'image' ? url : null,
    kind: 'preview', variantKey: 'original', priority: 'critical',
    ownerSurface: 'preview-modal', ownerRequestKey: `preview-modal:${url}`,
    enabled: kind === 'image',
  })
  return <div className={`relative flex w-full min-w-0 items-center justify-center ${state === 'loading' ? 'min-h-24' : 'min-h-0'}`} data-preview-media>
    {state === 'loading' && <div role="status" className="pointer-events-none absolute inset-0 flex items-center justify-center gap-2 text-sm text-muted-foreground">
      <IconLoader2 size={20} className="animate-spin motion-reduce:animate-none" aria-hidden />加载中…
    </div>}
    {state === 'failed' && <div role="alert" className="flex flex-col items-center gap-3 py-12 text-sm text-muted-foreground">
      <IconPhotoOff size={28} aria-hidden />暂时无法预览该素材
    </div>}
    {kind === 'image' && <img src={resource.renderUrl || url} alt={name || '图片预览'} draggable={false}
      onLoad={() => setState('ready')} onError={() => setState('failed')}
      className="pointer-events-auto max-h-[calc(100dvh-160px)] max-w-full object-contain" hidden={state === 'failed'} />}
    {kind === 'video' && <video src={url} controls autoPlay playsInline aria-label={name || '视频预览'}
      onLoadedData={() => setState('ready')} onError={() => setState('failed')}
      className="pointer-events-auto max-h-[calc(100dvh-160px)] max-w-full" hidden={state === 'failed'} />}
    {kind === 'audio' && <div className="flex w-full max-w-md flex-col items-center gap-6" hidden={state === 'failed'}>
      <IconMusic size={48} className="text-muted-foreground" aria-hidden />
      <audio src={url} controls aria-label={name || '音频预览'} className="pointer-events-auto w-full"
        onLoadedMetadata={() => setState('ready')} onError={() => setState('failed')} />
    </div>}
  </div>
}
