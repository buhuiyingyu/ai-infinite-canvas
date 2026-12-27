// 提供节点右键菜单及目标选区协调，基础图操作继续调用画布 Store。
import { useCallback, useEffect, useMemo, useState, type MouseEvent } from 'react'
import { useReactFlow, type Node } from '@xyflow/react'
import { useRFStore } from '@/stores/canvasStore'
import { useUIStore } from '@/stores/uiStore'
import { useInsertMenuStore } from '@/stores/insertMenuStore'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuShortcut } from '@/components/ui/dropdown-menu'
import { toast } from '@/components/toast'
import { isCanvasUploadPlaceholder } from '../import/canvasUploadPlaceholder'
import { requestNodeRename } from '../nodes/function/rename'

// 仅统一画布右键菜单外观，不影响其他下拉菜单；键盘聚焦与鼠标悬停使用相同底色。
const ITEM_CLASS_NAME = 'justify-between gap-[18px] rounded-lg px-[10px] py-[7px] text-[12.5px] leading-[normal] font-medium text-[#1a1d23] hover:bg-[#f7f9fc] focus:bg-[#f7f9fc] focus:text-[#1a1d23] data-[variant=destructive]:text-[#d4493f] data-[variant=destructive]:focus:bg-[#f7f9fc] data-[variant=destructive]:focus:text-[#d4493f] data-disabled:cursor-default data-disabled:text-[#9aa3b2] data-disabled:opacity-100 data-disabled:hover:bg-transparent'
const SHORTCUT_CLASS_NAME = 'text-[11px] font-medium tracking-normal text-[#9aa3b2]!'

type MenuTarget = {
  nodeId: string
  x: number
  y: number
  flowPosition: { x: number; y: number }
  selectedIds: string[]
  flowId: string | null | undefined
  projectId: string | null | undefined
}

// 与节点生成遮罩使用相同运行态；提交、排队和生成期间不开放右键操作。
function canOpenNodeContextMenu(node: Node | undefined): boolean {
  return Boolean(node) && !['submitting', 'queued', 'running'].includes(String(node?.data.status))
}

// 右击未选中节点时切换选区，已选中节点保留多选；记录落点而不是菜单点击位置。
export function useCanvasNodeContextMenu() {
  const [target, setTarget] = useState<MenuTarget | null>(null)
  const rf = useReactFlow()
  // 关闭只清理菜单，不改变选区或图历史。
  const close = useCallback(() => setTarget(null), [])
  // 输入区域保留原生文本菜单；运行中节点关闭旧菜单，且不改变现有选区。
  const open = useCallback((event: MouseEvent, node: Node) => {
    if (event.target instanceof Element && event.target.closest('input, textarea, [contenteditable="true"]')) return
    event.preventDefault()
    event.stopPropagation()
    const state = useRFStore.getState()
    if (!canOpenNodeContextMenu(state.nodes.find(item => item.id === node.id))) {
      setTarget(null)
      return
    }
    const selectedIds = node.selected ? state.nodes.filter(item => item.selected).map(item => item.id) : [node.id]
    if (!node.selected) useRFStore.setState({
      nodes: state.nodes.map(item => ({ ...item, selected: item.id === node.id })),
      edges: state.edges.map(edge => edge.selected ? { ...edge, selected: false } : edge),
    })
    useInsertMenuStore.getState().closeMenu()
    const ui = useUIStore.getState()
    setTarget({ nodeId: node.id, x: event.clientX, y: event.clientY,
      flowPosition: rf.screenToFlowPosition({ x: event.clientX, y: event.clientY }, { snapToGrid: false }),
      selectedIds, flowId: ui.currentFlow.id, projectId: ui.currentProject?.id })
  }, [rf])
  return { target, open, close }
}

// 菜单以无描边投影浮层展示并派发动作；Entity 隐藏改名入口，目标进入运行态立即关闭。
export function CanvasNodeContextMenu({ target, onClose }: { target: MenuTarget; onClose: () => void }) {
  const nodes = useRFStore(state => state.nodes)
  const canPaste = useRFStore(state => Boolean(state.clipboard?.nodes.length))
  const viewOnly = useUIStore(state => state.viewOnly)
  const flowId = useUIStore(state => state.currentFlow.id)
  const projectId = useUIStore(state => state.currentProject?.id)
  const insertOpen = useInsertMenuStore(state => state.open)
  const selected = nodes.filter(node => node.selected)
  const node = nodes.find(item => item.id === target.nodeId)
  const valid = canOpenNodeContextMenu(node) && flowId === target.flowId && projectId === target.projectId
    && selected.length === target.selectedIds.length && selected.every(item => target.selectedIds.includes(item.id))
  const canCopy = selected.some(item => !isCanvasUploadPlaceholder(item))
  const showRename = node?.data.kind !== 'entity'
  const canRename = showRename && selected.length === 1 && !isCanvasUploadPlaceholder(selected[0])
    && (node?.type === 'taskNode' || node?.type === 'groupNode')
  const mod = navigator.platform.toLowerCase().includes('mac') ? '⌘' : 'Ctrl+'
  const anchor = useMemo(() => ({ getBoundingClientRect: () => new DOMRect(target.x, target.y, 0, 0) }), [target.x, target.y])

  useEffect(() => {
    if (!valid || insertOpen) onClose()
  }, [valid, insertOpen, onClose])

  // 等 Portal 焦点管理卸载后再恢复，避免清理过程把画布／名称输入框的焦点移回 body。
  const restoreFocus = useCallback((rename = false) => {
    window.setTimeout(() => {
      const ui = useUIStore.getState()
      if (ui.currentFlow.id !== target.flowId || ui.currentProject?.id !== target.projectId) return
      document.querySelector<HTMLElement>('.tc-canvas[tabindex]')?.focus({ preventScroll: true })
      if (rename && !ui.viewOnly && canOpenNodeContextMenu(useRFStore.getState().nodes.find(node => node.id === target.nodeId))) requestNodeRename(target.nodeId)
    }, 0)
  }, [target.flowId, target.projectId, target.nodeId])
  // 执行时重读运行态和只读状态，防止状态已更新但菜单尚未卸载时触发操作。
  const execute = (action: 'rename' | 'copy' | 'paste' | 'duplicate' | 'delete') => {
    if (!valid || !canOpenNodeContextMenu(useRFStore.getState().nodes.find(node => node.id === target.nodeId))
      || (action !== 'copy' && useUIStore.getState().viewOnly)) return
    onClose()
    restoreFocus(action === 'rename' && canRename)
    try {
      const state = useRFStore.getState()
      if (action === 'copy' && canCopy) state.copySelected()
      if (action === 'paste' && canPaste) state.pasteFromClipboardAt(target.flowPosition)
      if (action === 'duplicate' && canCopy) state.duplicateSelected()
      if (action === 'delete') state.removeSelected()
    } catch (error) {
      toast(error instanceof Error ? error.message : '节点操作失败', 'error')
    }
  }

  return <DropdownMenu open={valid && !insertOpen} modal={false} onOpenChange={open => { if (!open) onClose() }}>
    <DropdownMenuContent anchor={anchor} align="start" sideOffset={2} finalFocus={false}
      aria-label="节点操作" className="w-[196px] rounded-xl border-0 bg-white p-1.5 ring-0 shadow-[0_1px_2px_rgba(30,40,60,0.06),0_10px_28px_rgba(30,40,60,0.14)]"
      onKeyDown={event => { if (event.key === 'Escape') restoreFocus(); event.stopPropagation() }}
      onContextMenu={event => event.preventDefault()}>
      {showRename && <DropdownMenuItem className={ITEM_CLASS_NAME} disabled={viewOnly || !canRename} onClick={() => execute('rename')}>重命名<DropdownMenuShortcut className={SHORTCUT_CLASS_NAME}>双击标题</DropdownMenuShortcut></DropdownMenuItem>}
      <DropdownMenuItem className={ITEM_CLASS_NAME} disabled={!canCopy} onClick={() => execute('copy')}>复制<DropdownMenuShortcut className={SHORTCUT_CLASS_NAME}>{mod}C</DropdownMenuShortcut></DropdownMenuItem>
      <DropdownMenuItem className={ITEM_CLASS_NAME} disabled={viewOnly || !canPaste} onClick={() => execute('paste')}>粘贴<DropdownMenuShortcut className={SHORTCUT_CLASS_NAME}>{mod}V</DropdownMenuShortcut></DropdownMenuItem>
      <DropdownMenuItem className={ITEM_CLASS_NAME} disabled={viewOnly || !canCopy} onClick={() => execute('duplicate')}>创建副本<DropdownMenuShortcut className={SHORTCUT_CLASS_NAME}>{mod}D</DropdownMenuShortcut></DropdownMenuItem>
      <DropdownMenuSeparator className="mx-0.5 my-1 bg-[#e4e8ee]" />
      <DropdownMenuItem className={ITEM_CLASS_NAME} disabled={viewOnly} variant="destructive" onClick={() => execute('delete')}>删除<DropdownMenuShortcut className={SHORTCUT_CLASS_NAME}>Del</DropdownMenuShortcut></DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
}
