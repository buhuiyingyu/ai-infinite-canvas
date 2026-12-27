// 对话框、普通文本域和富文本节点共用的分页斜杠菜单，保留后端顺序和可用状态。
import React from 'react'
import { createPortal } from 'react-dom'
import { buttonVariants } from '@/components/ui/button'
import type { SkillItem, SkillMode, SkillSource } from '@/api/skills'
import { useSkillCatalog } from './useSkillCatalog'
import { SkillCover, SkillResultsState } from './SkillElements'
import { skillDisabledReason, skillModeLabels } from './skillSelection'
import { useInlineMenuPosition, type InlineMenuTriggerRect } from '../useInlineMenuPosition'

export type SkillSlashMenuHandle = { onKeyDown: (event: React.KeyboardEvent) => boolean }

// 使用与候选条目一致的封面、名称和描述占位；续页只补一行，已有条目仍可选择。
function SkillSlashSkeleton({ empty }: { empty: boolean }) {
  return <div role="status" aria-label="正在加载 Skill" data-skill-loading>
    <div aria-hidden="true" className="animate-pulse motion-reduce:animate-none">
      {Array.from({ length: empty ? 5 : 1 }, (_, index) => <div key={index} className="flex items-center gap-2 p-2">
        <span className="size-[34px] shrink-0 rounded-lg bg-muted" />
        <span className="grid min-w-0 flex-1 gap-2"><span className="h-3 w-2/3 rounded bg-muted" /><span className="h-3 w-5/6 rounded bg-muted" /></span>
      </div>)}
    </div>
  </div>
}

// 节点菜单使用参考原型的 260px 高度，继续由共用定位限制在可用视口内。
function getNodeMenuHeight() { return 260 }

// 节点斜杠菜单使用参考尺寸及投影，外层按圆角裁切、内层滚动；保留跟随定位与候选交互。
export function SkillSlashMenu({ mode, source, query, anchor, onPick, onClose, ref, ownerId, disabled = false, getTriggerRect, width = source === 'node' ? 288 : 340, placement = 'top' }: {
  getTriggerRect: () => InlineMenuTriggerRect | null
  width?: number
  placement?: 'top' | 'bottom'
  mode: SkillMode; source: SkillSource; query: string; anchor: HTMLElement | null;
  onPick: (skill: SkillItem) => void; onClose: () => void; ref?: React.Ref<SkillSlashMenuHandle>; ownerId?: string; disabled?: boolean
}) {
  const catalog = useSkillCatalog({ mode, canvas: source === 'node', source, query })
  const menuId = React.useId()
  const [active, setActive] = React.useState(0)
  const rootRef = React.useRef<HTMLDivElement>(null)
  const position = useInlineMenuPosition(anchor, getTriggerRect, width, placement, source === 'node' ? getNodeMenuHeight : undefined)
  const rows = catalog.items
  const selectable = rows.flatMap((skill, index) => !disabled && !skill.disabled ? [index] : [])
  const selected = selectable.includes(active) ? active : selectable[0] ?? -1
  // 在已追加的完整序列中只找一次分界，不能按分类或每页各自分组。
  const firstDisabled = source === 'node' ? rows.findIndex(skill => skill.disabled) : -1
  const unavailableLabel = `当前${skillModeLabels[mode]}节点不可用`
  React.useEffect(() => setActive(0), [query, mode, source])
  React.useEffect(() => {
    rootRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: 'nearest' })
  }, [selected])
  React.useEffect(() => {
    if (!anchor) return
    anchor.setAttribute('aria-controls', menuId)
    anchor.setAttribute('aria-expanded', 'true')
    if (selected >= 0) anchor.setAttribute('aria-activedescendant', `${menuId}-${selected}`)
    else anchor.removeAttribute('aria-activedescendant')
    return () => {
      anchor.removeAttribute('aria-controls')
      anchor.removeAttribute('aria-expanded')
      anchor.removeAttribute('aria-activedescendant')
    }
  }, [anchor, menuId, rows.length, selected])
  React.useImperativeHandle(ref, () => ({
    // 返回是否消费按键，防止菜单确认同时触发聊天发送或节点保存。
    onKeyDown(event) {
      if (event.nativeEvent.isComposing) return false
      if (event.key === 'PageDown' && catalog.hasMore) {
        event.preventDefault()
        event.stopPropagation()
        if (catalog.error) catalog.retry()
        else catalog.loadMore()
        return true
      }
      if (!['ArrowDown', 'ArrowUp', 'Enter', 'Tab', 'Escape'].includes(event.key)) return false
      if (event.key === 'Tab' && !rows.length && !catalog.error) return false
      event.preventDefault()
      event.stopPropagation()
      if (event.key === 'Escape') onClose()
      // 仅空列表错误使用 Enter 重试；翻页失败仍保留原有条目确认语义。
      else if (catalog.error && !rows.length && (event.key === 'Enter' || event.key === 'Tab')) {
        if (event.key === 'Enter') catalog.retry()
        else rootRef.current?.querySelector('button')?.focus()
      }
      else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        const index = selectable.indexOf(selected)
        setActive(selectable[(index + (event.key === 'ArrowDown' ? 1 : selectable.length - 1)) % selectable.length] ?? -1)
      }
      else if (selected >= 0 && !disabled && !rows[selected].disabled) onPick(rows[selected])
      return true
    },
  }))
  // 名称与描述在剩余宽度内省略，不重复展示禁用原因；分组不改变行 ID 和完整序列中的键盘索引。
  const renderRows = (items: SkillItem[], offset = 0) => items.map((skill, rowIndex) => {
    const index = offset + rowIndex
    const unavailable = disabled || skill.disabled
    const reason = skill.disabled ? skillDisabledReason(source === 'node') : undefined
    return <button id={`${menuId}-${index}`} type="button" role="option" aria-selected={index === selected} aria-disabled={unavailable} tabIndex={-1} disabled={unavailable} title={reason} className={buttonVariants({ variant: index === selected ? 'secondary' : 'ghost', className: 'skill-slash-row h-auto w-full justify-start gap-2 whitespace-normal p-2 text-left' })} key={skill.id}
      onMouseEnter={() => { if (!unavailable) setActive(index) }} onClick={() => { if (!unavailable) onPick(skill) }}>
      <SkillCover skill={skill} className="size-[34px] shrink-0 rounded-lg" /><span className="grid min-w-0 flex-1 gap-0.5"><strong className="truncate text-xs" title={skill.name}>{skill.name}</strong><small className="truncate text-xs font-normal text-muted-foreground" title={skill.description}>{skill.description}</small></span>
    </button>
  })
  // 浮层继承输入区的节点归属；重试等按钮取得焦点时也不会被节点误判为外部输入。
  // 弹窗内的自定义菜单留在所属 Portal，避免盖住后开的嵌套弹窗。
  return createPortal(<div ref={rootRef} className={`skill-slash-menu nodrag nopan nowheel fixed z-60 max-h-[min(320px,45dvh)] overflow-hidden bg-popover text-popover-foreground ${source === 'node' ? 'border-0 rounded-[12px] shadow-[0_12px_28px_rgba(34,39,60,0.16)]' : 'rounded-lg shadow-md ring-1 ring-foreground/10'}`} style={position} data-text-editor-owner={ownerId}
    data-node-ui-owner={anchor?.closest('[data-node-ui-owner]')?.getAttribute('data-node-ui-owner') ?? undefined}
    onMouseDown={event => event.preventDefault()} onPointerDown={event => event.stopPropagation()} onWheel={event => event.stopPropagation()}
    onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); onClose(); anchor?.focus() } }}>
    {/* 滚动条和骨架屏由外层圆角统一裁切，滚动事件仍绑定实际滚动容器以保留触底续页。 */}
    <div className="h-full overflow-x-hidden overflow-y-auto p-2" onScroll={event => {
      const element = event.currentTarget
      if (!catalog.error && element.scrollHeight - element.scrollTop - element.clientHeight <= 24) catalog.loadMore()
    }}>
    <header className="flex flex-wrap justify-between gap-2 px-1.5 py-1 text-xs"><strong>Skill</strong>{disabled && <span>Skill 暂不可选</span>}</header>
    <div id={menuId} role="listbox" aria-label="选择 Skill" aria-busy={catalog.loading}>
      {firstDisabled < 0 ? renderRows(rows) : <>
        {renderRows(rows.slice(0, firstDisabled))}
        <div role="group" aria-label={unavailableLabel}><h3 className="p-1.5 text-xs text-muted-foreground">{unavailableLabel}</h3>{renderRows(rows.slice(firstDisabled), firstDisabled)}</div>
      </>}
    </div>
    {catalog.loading && !catalog.error ? <SkillSlashSkeleton empty={!rows.length} /> : <SkillResultsState {...catalog} empty={!rows.length} />}
    </div>
  </div>, anchor?.closest('.ui-modal-layer') ?? document.body)
}
