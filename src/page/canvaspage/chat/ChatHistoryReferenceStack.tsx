// 历史用户消息专用的素材叠放区，按容器宽度收紧间距，极多素材保留横向滚动。
import { useEffect, useRef, useState } from 'react'
import type { ChatAttachmentItem } from './ChatAttachments'
import { ChatReferenceChip } from './ChatReferenceChip'

// 仅测量展示容器；不修改素材顺序、引用数据或卡片审核交互。
export function ChatHistoryReferenceStack({ items }: { items: ChatAttachmentItem[] }) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [availableWidth, setAvailableWidth] = useState<number | null>(null)
  const count = items.length
  const defaultWidth = 38 + Math.max(0, count - 1) * 14
  const minimumWidth = 38 + Math.max(0, count - 1) * 6
  const overflow = availableWidth !== null && minimumWidth > availableWidth

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const observer = new ResizeObserver(([entry]) => setAvailableWidth(entry.contentRect.width))
    observer.observe(container)
    return () => observer.disconnect()
  }, [count])

  if (!count) return null
  return <div ref={containerRef} className="tc-ai-chat-bubble__attachments flex min-w-0 max-w-full items-center gap-2"
    style={{ width: defaultWidth }}>
    <div className="min-w-0 flex-1 overflow-x-auto overflow-y-hidden rounded-md" role="region" aria-label="引用素材"
      tabIndex={overflow ? 0 : undefined}>
      {/* 末张占完整宽度，其余轨道在 6～14px 之间分摊空间；避免缩小卡片或修改排列顺序。 */}
      <div className="isolate grid" style={{
        width: '100%', minWidth: minimumWidth, maxWidth: defaultWidth,
        gridTemplateColumns: count > 1 ? `repeat(${count - 1}, minmax(6px, 1fr)) 38px` : '38px',
      }}>
        {items.map((item, index) => <div key={item.key} className="relative w-9.5" style={{ zIndex: count - index }}>
          <ChatReferenceChip item={item} card thumbnailOnly />
        </div>)}
      </div>
    </div>
    {overflow && <span className="shrink-0 text-[11px] leading-4 text-white/80">共 {count} 项</span>}
  </div>
}
