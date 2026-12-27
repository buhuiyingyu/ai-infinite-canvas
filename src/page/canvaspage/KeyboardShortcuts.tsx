import { useEffect } from 'react'
import { isTextInputElement } from '@/lib/isTextInputElement'
import { useRFStore } from '@/stores/canvasStore'
import { getCanvasSelection } from './canvasSelection'
import { useUIStore } from '@/stores/uiStore'
import { useCanvasHistoryActions } from '@/storeHooks/useCanvasHistoryActions'
import { handleCopyShortcut } from './nodes/function/copy'
import { handleDeleteShortcut } from './nodes/function/delete'
import { handleImportWorkflowShortcut, handlePasteShortcut } from './nodes/function/paste'

// 仅保留画布重做。普通 Ctrl/Cmd+Z 不消费，输入区继续使用各自的编辑历史。
function handleRedoShortcut(
  e: KeyboardEvent,
  mod: boolean,
  isTextInput: boolean,
  redo: () => void,
) {
  if (((mod && e.key.toLowerCase() === 'z' && e.shiftKey) || (mod && e.key.toLowerCase() === 'y')) && !isTextInput) {
    e.preventDefault()
    redo()
  }
}

function handleSelectionShortcut(
  e: KeyboardEvent,
  mod: boolean,
  isTextInput: boolean,
  selectAll: () => void,
  invertSelection: () => void,
) {
  if (mod && e.key.toLowerCase() === 'a' && !e.shiftKey && !isTextInput) {
    e.preventDefault()
    selectAll()
  }
  if (mod && e.key.toLowerCase() === 'a' && e.shiftKey && !isTextInput) {
    e.preventDefault()
    invertSelection()
  }
}

// 仅单独选中一个组时解组，混选和多选不能通过快捷键绕过工具条限制。
function handleGroupShortcut(
  e: KeyboardEvent,
  mod: boolean,
  isTextInput: boolean,
  addGroupForSelection: () => void,
  ungroupGroupNode: (id: string) => void,
) {
  if (!(mod && e.key.toLowerCase() === 'g' && !isTextInput)) return

  if (e.shiftKey) {
    const { singleGroupId } = getCanvasSelection(useRFStore.getState().nodes)
    if (!singleGroupId) return
    e.preventDefault()
    ungroupGroupNode(singleGroupId)
    return
  }

  e.preventDefault()
  addGroupForSelection()
}

// Escape 统一清除画布选区。
function handleEscapeShortcut(e: KeyboardEvent, clearSelection: () => void) {
  if (e.key === 'Escape') {
    e.preventDefault()
    clearSelection()
  }
}

function handleLayoutShortcut(e: KeyboardEvent, isTextInput: boolean, formatTree: () => void) {
  if (!isTextInput && e.key.toLowerCase() === 'l') {
    e.preventDefault()
    formatTree()
  }
}

function handleRunShortcut(e: KeyboardEvent, mod: boolean, isTextInput: boolean) {
  if (mod && e.key === 'Enter' && !isTextInput) {
    e.preventDefault()
    useRFStore.getState().runSelected()
  }
}

// 只识别单独按住 Alt／Option 的首次按键，避免输入法、AltGr 和长按误断线。
function getDisconnectDirection(e: KeyboardEvent, isMac: boolean) {
  if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.repeat || e.isComposing) return
  // macOS 的 Option 即使带有 AltGraph 标志也应生效。组合后字符可能变成引号，优先按物理键位区分方向。
  if (!isMac && e.getModifierState('AltGraph')) return
  const key = e.code || e.key
  if (key === 'BracketLeft' || key === '[') return 'incoming'
  if (key === 'BracketRight' || key === ']') return 'outgoing'
}

// 绑定画布键盘快捷键，并在卸载时清理事件监听。
export default function KeyboardShortcuts({ className }: { className?: string }) {
  void className
  const removeSelected = useRFStore((s) => s.removeSelected)
  const disconnectSelection = useRFStore((s) => s.disconnectSelection)
  const copySelected = useRFStore((s) => s.copySelected)
  const importWorkflow = useRFStore((s) => s.importWorkflow)
  const { redo } = useCanvasHistoryActions()
  const selectAll = useRFStore((s) => s.selectAll)
  const clearSelection = useRFStore((s) => s.clearSelection)
  const invertSelection = useRFStore((s) => s.invertSelection)
  const addGroupForSelection = useRFStore((s) => s.addGroupForSelection)
  const ungroupGroupNode = useRFStore((s) => s.ungroupGroupNode)
  const viewOnly = useUIStore(s => s.viewOnly)
  const formatTree = useRFStore((s) => s.formatTree)

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return
    let windowFocused = typeof document === 'undefined' ? true : document.hasFocus()
    let lastInteractionInsideApp = true
    const handleWindowFocus = () => {
      windowFocused = true
    }
    const handleWindowBlur = () => {
      windowFocused = false
      lastInteractionInsideApp = false
    }
    const rootEl = document.getElementById('root')
    const handlePointerDown = (event: PointerEvent) => {
      if (!rootEl) {
        lastInteractionInsideApp = true
        return
      }
      const target = event.target as Node | null
      lastInteractionInsideApp = target ? rootEl.contains(target) : false
    }
    // 按焦点和只读状态分发快捷键，断线仅消费实际修改了选区连线的按键。
    // 窗口重新聚焦后允许来自应用节点的按键，避免保留的画布焦点无法删除选区。
    // 只读时保留文本复制，阻止画布修改快捷键进入操作层。
    function onKey(e: KeyboardEvent) {
      // 菜单处理自己的方向键和 Escape；编辑器已消费的按键不再操作画布。
      if (e.defaultPrevented || (e.target instanceof Element && e.target.closest('[role="menu"]'))) return
      if (!windowFocused || (typeof document.hasFocus === 'function' && !document.hasFocus())) {
        return
      }
      const targetNode = e.target instanceof Node ? e.target : null
      if (!lastInteractionInsideApp && !(targetNode && rootEl?.contains(targetNode))) {
        return
      }
      const isMac = navigator.platform.toLowerCase().includes('mac')
      const mod = isMac ? e.metaKey : e.ctrlKey
      const target = e.target as HTMLElement | null
      const focusTarget = document.activeElement as HTMLElement | null
      const isTextInput =
        isTextInputElement(target) ||
        isTextInputElement(focusTarget)
      const selection = window.getSelection()
      const hasTextSelection = Boolean(selection && !selection.isCollapsed && selection.toString().trim().length)
      if (viewOnly && !isTextInput) {
        handleCopyShortcut(e, mod, isTextInput, hasTextSelection, copySelected)
        if (["Delete", "Backspace"].includes(e.key) || (mod && (["v", "d", "y", "g", "enter"].includes(e.key.toLowerCase()) || (e.shiftKey && e.key.toLowerCase() === 'z'))) || e.key.toLowerCase() === "l") e.preventDefault()
        return
      }
      const direction = getDisconnectDirection(e, isMac)
      if (direction) {
        if (isTextInput || target?.isContentEditable || focusTarget?.isContentEditable) return
        if (target instanceof Element && target.closest('[role="dialog"], [role="alertdialog"]')) return
        if (disconnectSelection(direction)) e.preventDefault()
        return
      }
      handleDeleteShortcut(e, isTextInput, viewOnly, removeSelected)
      handleCopyShortcut(e, mod, isTextInput, hasTextSelection, copySelected)
      if (mod && !e.shiftKey && e.key.toLowerCase() === 'd' && !isTextInput) {
        e.preventDefault()
        if (!useUIStore.getState().viewOnly) useRFStore.getState().duplicateSelected()
      }
      handlePasteShortcut(e, mod, isTextInput)
      handleImportWorkflowShortcut(e, mod, isTextInput, viewOnly, importWorkflow)
      handleRedoShortcut(e, mod, isTextInput, redo)
      handleSelectionShortcut(e, mod, isTextInput, selectAll, invertSelection)
      handleGroupShortcut(
        e,
        mod,
        isTextInput,
        addGroupForSelection,
        ungroupGroupNode,
      )
      handleEscapeShortcut(e, clearSelection)
      handleLayoutShortcut(e, isTextInput, formatTree)
      handleRunShortcut(e, mod, isTextInput)
    }
    const pointerOptions: AddEventListenerOptions = { capture: true }
    window.addEventListener('focus', handleWindowFocus)
    window.addEventListener('blur', handleWindowBlur)
    window.addEventListener('pointerdown', handlePointerDown, pointerOptions)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('focus', handleWindowFocus)
      window.removeEventListener('blur', handleWindowBlur)
      window.removeEventListener('pointerdown', handlePointerDown, pointerOptions)
    }
  }, [
    removeSelected,
    disconnectSelection,
    copySelected,
    importWorkflow,
    addGroupForSelection,
    ungroupGroupNode,
    redo,
    selectAll,
    clearSelection,
    invertSelection,
    viewOnly,
    formatTree,
  ])

  return null
}
