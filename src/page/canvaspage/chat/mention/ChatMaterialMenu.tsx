// 展示会话素材候选；各入口跟随 @ 触发符，沿用内容高度并通过 Portal 避免裁切。
import React from 'react'
import { createPortal } from 'react-dom'
import { CanvasNodeKindIcon } from '../../nodes/CanvasNodeTypeIcon'
import { getChatMaterialGroup, type ChatMaterial } from './chatMentionMaterials'
import { useInlineMenuPosition, type InlineMenuTriggerRect } from '@/page/components/useInlineMenuPosition'

// 三入口共用紧凑候选分组与定位；Entity 使用圆头像，图片和视频使用 24px 圆角缩略图并为右侧图标留白。
export function ChatMaterialMenu({ anchor, id, items, selected, hasMaterials, onPick, onHover, inline = false, getTriggerRect, width = 340, placement = 'top', compactEmpty = false }: {
  getTriggerRect: () => InlineMenuTriggerRect | null
  width?: number
  placement?: 'top' | 'bottom'
  compactEmpty?: boolean
  anchor: HTMLElement | null
  id: string
  items: ChatMaterial[]
  selected: number
  hasMaterials: boolean
  onPick: (item: ChatMaterial) => void
  onHover: (index: number) => void
  inline?: boolean
}) {
  const rootRef = React.useRef<HTMLDivElement>(null)
  // 列表内部可滚动，读取完整内容高度而非已经收缩的浮层高度。
  const getContentHeight = React.useCallback(() => {
    const root = rootRef.current
    if (!root) return 0
    const header = root.querySelector('header')!
    const list = root.querySelector<HTMLElement>('[role="listbox"]')!
    return header.getBoundingClientRect().height + list.scrollHeight + root.offsetHeight - root.clientHeight
  }, [items, hasMaterials, compactEmpty])
  const position = useInlineMenuPosition(anchor, getTriggerRect, width, placement, getContentHeight)
  // React Flow 的全局捕获监听会先卸载工具栏；节点模式在 window 捕获阶段完成选择。
  React.useEffect(() => {
    if (!inline) return
    // 只拦截菜单候选本身，其他点击继续交给画布选择与拖动处理。
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target
      if (!(target instanceof Element) || !rootRef.current?.contains(target)) return
      const row = target.closest<HTMLElement>('[data-material-index]')
      const index = Number(row?.dataset.materialIndex)
      if (!row || !Number.isInteger(index) || !items[index] || items[index].disabledReason) return
      event.preventDefault()
      event.stopPropagation()
      onPick(items[index])
    }
    window.addEventListener('pointerdown', handlePointerDown, true)
    return () => window.removeEventListener('pointerdown', handlePointerDown, true)
  }, [inline, items, onPick])
  React.useEffect(() => {
    rootRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [selected, items.length])
  // 保留节点归属与捕获阶段选中逻辑，Portal 浮层可越过输入区边界。
  const menu = <div ref={rootRef} data-chat-material-menu className={`nodrag nopan nowheel z-60 flex flex-col overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-[0_10px_30px_#0002] fixed`} style={position} data-node-ui-owner={anchor?.closest('[data-node-ui-owner]')?.getAttribute('data-node-ui-owner') ?? undefined}
    onMouseDown={event => event.preventDefault()} onPointerDown={event => event.stopPropagation()} onWheel={event => event.stopPropagation()}>
    <header className="flex shrink-0 flex-wrap items-center justify-between gap-1 px-3 pt-2 pb-1">
      <strong className="text-xs leading-5 text-[#9AA3B2]">引用素材</strong>
    </header>
    <div id={id} role="listbox" aria-label="选择会话素材" className="min-h-0 overflow-y-auto overscroll-contain px-1.5 pb-1.5">
      {items.map((item, index) => {
        const group = getChatMaterialGroup(item.type)
        // 后续分组的边框仅保留原有占位，改为透明以去掉横线而不改变间距。
        return <React.Fragment key={item.sourceKey}>
          {(index === 0 || getChatMaterialGroup(items[index - 1].type) !== group) && <div id={`${id}-type-${group}`} role="presentation"
            className={`px-1.5 pb-0.5 text-xs leading-5 text-[#9AA3B2] ${index > 0 ? 'mt-0.5 border-t border-transparent pt-1' : ''}`}>
            {{ entity: 'Entity 主体', media: '添加参考', audio: '音频', text: '文档' }[group]}
          </div>}
          <button id={`${id}-${index}`} data-material-index={index} type="button" role="option" tabIndex={-1} aria-describedby={`${id}-type-${group}`} aria-selected={index === selected} aria-disabled={Boolean(item.disabledReason)} disabled={Boolean(item.disabledReason)} title={item.disabledReason || item.originalName || item.name}
          className="flex w-full cursor-pointer items-center gap-1.5 rounded-lg px-1.5 py-1.5 text-left text-sm enabled:hover:bg-[#E9EDF3] enabled:hover:text-[#1A1D23] enabled:aria-selected:bg-[#E9EDF3] enabled:aria-selected:text-[#1A1D23] disabled:cursor-not-allowed disabled:opacity-50"
          onMouseEnter={() => { if (!item.disabledReason) onHover(index) }} onClick={() => onPick(item)}>
          <span className={`flex shrink-0 items-center justify-center overflow-hidden bg-muted ${item.type === 'entity' ? 'size-5 rounded-full' : group === 'media' ? 'size-6 rounded-md' : 'size-5 rounded-md'}`} aria-hidden="true">
            {item.imageUrl ? <img src={item.imageUrl} alt="" draggable={false} className="size-full object-cover" /> : <CanvasNodeKindIcon kind={item.type} size={16} />}
          </span>
          <span className="min-w-0 flex-1"><span className="block truncate">{item.originalName ?? item.name}</span>{item.disabledReason && <small className="block text-xs text-muted-foreground">{item.disabledReason}</small>}</span>
          {/* 无障碍描述使用共用分组；右侧保留真实类型的视觉标识，不重复朗读或挤压自身宽度。 */}
          <span className={`flex shrink-0 items-center text-[#9AA3B2]${group === 'media' ? ' ml-1.5' : ''}`} aria-hidden="true">
            {item.type === 'entity'
              ? <span className="rounded-md bg-[#E9EDF3] px-1.5 py-px text-[10.5px] leading-[14px]">Entity</span>
              : <CanvasNodeKindIcon kind={item.type} size={16} />}
          </span>
        </button>
        </React.Fragment>
      })}
      {!items.length && <p className="p-2 text-xs text-muted-foreground">{hasMaterials ? '无匹配素材' : compactEmpty ? '暂无可引用素材' : '暂无可引用素材，请上传或从画布添加到会话框'}</p>}
    </div>
  </div>
  // 菜单跟随锚点所属弹窗层，保留其与嵌套弹窗的遮挡关系。
  return createPortal(menu, anchor?.closest('.ui-modal-layer') ?? document.body)
}
