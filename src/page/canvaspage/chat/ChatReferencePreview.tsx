// 展示悬浮素材内容；卸载或切换资源时停止媒体播放并释放播放器来源。
import React from 'react'
import { IconLoader2 } from '@tabler/icons-react'
import type { ChatAttachmentItem } from './ChatAttachments'
import { EntityImages } from '../components/EntityImages'
import { renderTextDocument, resolveTextDocument } from '../nodes/taskNode/richTextDocument'
import '../nodes/taskNode/components/richText.less'

// Entity 仅在悬浮层展示双图，不提供点击放大入口；文本保留原正文，普通媒体卸载后停止播放。
export function ChatReferencePreview({ item }: { item: ChatAttachmentItem }) {
  const [loading, setLoading] = React.useState(true)
  const [failed, setFailed] = React.useState(false)
  const mediaRef = React.useRef<HTMLMediaElement | null>(null)
  const textPreview = React.useMemo(() => {
    if (item.kind !== 'text') return null
    const text = item.textContent
    if (text === undefined) return '文本内容暂不可用'
    if (!text) return '暂无文本内容'
    // 提示词回退及历史快照可能是纯文字；不经 HTML 解析，避免换行和空格被折叠。
    if (!/<\/?[a-z][^>]*>/i.test(text)) return text
    try {
      const document = resolveTextDocument(text)
      const empty = document.content?.every(node => node.type === 'paragraph' && !node.content?.length)
      return empty ? '暂无文本内容' : renderTextDocument(document)
    } catch {
      // 不支持的格式仍以 React 文本安全展示原串；预览失败不改写节点或消息快照。
      return text
    }
  }, [item.kind, item.textContent])
  React.useEffect(() => {
    const media = mediaRef.current
    if (media) {
      // StrictMode 会模拟卸载后重挂载；重挂载时恢复来源，再按浏览器规则开始静音视频。
      media.src = item.url!
      media.load()
      if (item.kind === 'video') void media.play().catch(() => {})
    }
    return () => {
      if (!media) return
      media.pause()
      media.removeAttribute('src')
      media.load()
    }
  }, [item.kind, item.url])
  // 本地或远端预览读取失败只反馈预览状态，不修改上传结果。
  const fail = () => { setLoading(false); setFailed(true) }
  const mediaClass = 'block max-h-[min(272px,calc(100dvh-24px))] max-w-[min(312px,calc(100vw-24px))] rounded-md object-contain'
  if (item.kind === 'entity') return <div className="w-72 max-w-[calc(100vw-24px)]">
    {item.auditViews && <EntityImages images={item.auditViews} name={item.label}
      functionType={item.entityFunctionType} preview />}
  </div>
  if (item.kind === 'text') return <div className="tc-rich-text max-h-[min(272px,calc(100dvh-24px))] w-72 max-w-[calc(100vw-24px)] overflow-y-auto whitespace-pre-wrap [overflow-wrap:anywhere] p-3 text-sm" aria-label="文本内容预览">
    {textPreview}
  </div>
  return <div className={`relative ${loading ? 'min-h-24 min-w-40' : ''}`}>
    {loading && <span role="status" aria-label="素材预览加载中" className="pointer-events-none absolute inset-0 grid place-items-center">
      <IconLoader2 size={20} className="animate-spin motion-reduce:animate-none" />
    </span>}
    {failed && <p className="p-3 text-xs text-muted-foreground">暂时无法预览该素材</p>}
    {item.kind === 'image' && <img src={item.url ?? undefined} alt="素材预览" hidden={failed} onLoad={() => setLoading(false)} onError={fail} className={mediaClass} />}
    {item.kind === 'video' && <video ref={mediaRef as React.Ref<HTMLVideoElement>} src={item.url ?? undefined} hidden={failed}
      autoPlay muted loop playsInline onLoadedData={() => setLoading(false)} onError={fail} className={mediaClass} />}
    {item.kind === 'audio' && <audio ref={mediaRef as React.Ref<HTMLAudioElement>} src={item.url ?? undefined} hidden={failed}
      controls preload="metadata" onLoadedMetadata={() => setLoading(false)} onError={fail} className="block w-72 max-w-[calc(100vw-24px)]" />}
  </div>
}
