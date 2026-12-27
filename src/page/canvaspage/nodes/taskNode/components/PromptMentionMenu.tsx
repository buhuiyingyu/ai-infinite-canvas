// 普通节点文本域的引用候选浮层：保留原列表样式与选择行为，跟随 @ 字符定位。
import React from 'react'
import { createPortal } from 'react-dom'
import { useInlineMenuPosition } from '@/page/components/useInlineMenuPosition'
import { getTextareaCaretMetrics } from '../getTextareaCaretMetrics'
import type { MentionSuggestionItem } from './PromptSection'

// 从文本域镜像读取触发符坐标；原有 220px 最大高度与下方优先展示保持不变。
export function PromptMentionMenu({ anchor, at, items, loading, selected, onPick, onHover }: {
  anchor: HTMLTextAreaElement | null; at: number | null; items: MentionSuggestionItem[]; loading: boolean;
  selected: number; onPick: (item: MentionSuggestionItem) => void; onHover: (index: number) => void;
}) {
  const contentRef = React.useRef<HTMLDivElement>(null)
  // 只测量 @ 本身，后续查询变长不会把浮层推到查询末尾。
  const getTriggerRect = React.useCallback(() => {
    if (!anchor || at === null) return null
    const rect = getTextareaCaretMetrics(anchor, at)
    return { left: rect.left, top: rect.top, bottom: rect.top + rect.lineHeight }
  }, [anchor, at, items])
  // 内层内容不受外层限高影响，保留原先随内容变化的高度。
  const getContentHeight = React.useCallback(() => Math.min(220, (contentRef.current?.scrollHeight ?? 0) + 16), [items, loading])
  const width = anchor ? Math.min(320, Math.max(220, anchor.getBoundingClientRect().width - 16)) : 280
  const position = useInlineMenuPosition(anchor, getTriggerRect, width, 'bottom', getContentHeight)
  return createPortal(<div className="fixed rounded-lg p-2 bg-card shadow-sm z-60 overflow-y-auto overflow-x-hidden" style={position}
    data-prompt-mention-menu data-node-ui-owner={anchor?.closest('[data-node-ui-owner]')?.getAttribute('data-node-ui-owner') ?? undefined}>
    <div ref={contentRef}><span className="text-xs text-muted-foreground mb-1">选择引用</span>
      {items.map((item, index) => {
        const avatar = (typeof item?.profile_picture_url === 'string' && item.profile_picture_url.trim()) || null
        const username = item.username
        const display = item.display_name || username
        return <div key={username} onMouseDown={event => { event.preventDefault(); onPick(item) }} onMouseEnter={() => onHover(index)}
          className="rounded-lg cursor-pointer flex items-center gap-2" style={{ padding: '6px 8px', background: index === selected ? 'rgba(59,130,246,0.15)' : 'transparent' }}>
          {avatar && <img src={avatar} alt={`@${username}`} className="w-5.5 h-5.5 rounded-full object-cover shrink-0" />}
          <div className="flex flex-col gap-0.5 min-w-0"><span className="text-sm line-clamp-1">{display}</span><span className="text-xs text-muted-foreground line-clamp-1">@{username} · 资产引用</span></div>
        </div>
      })}
      {loading && <span className="text-xs text-muted-foreground">加载中...</span>}
      {!loading && items.length === 0 && <span className="text-xs text-muted-foreground">无匹配引用</span>}
    </div>
  </div>, anchor?.closest('.ui-modal-layer') ?? document.body)
}
