// 协调文本正文的编辑、草稿提交以及卡片和 Portal 操作区的焦点边界。
import React from 'react'
import { useRFStore } from '@/stores/canvasStore'
import { handleNodeWheelCapture } from '../nodeWheel'
import { FLUSH_TEXT_EDIT_EVENT, useCommitTextEditing } from '../function/text-edit'
import type { TextNodeDraft } from './textNodeContent'

// 编辑状态随节点挂载，暂时隐藏操作区时仍保留正文草稿和生成入口。
export function useTaskTextEditing(id: string, viewOnly: boolean, isPlainTextNode: boolean, showBottomToolbar: boolean) {
  const updateNodeData = useRFStore(state => state.updateNodeData)
  const nodeShellRef = React.useRef<HTMLDivElement | null>(null)
  const textContentRef = React.useRef<HTMLElement | null>(null)
  // 正文仍可滚动时拦截画布滚轮；到边界或使用 Ctrl/Meta 缩放时放行。
  const handleTextWheelCapture: React.WheelEventHandler<HTMLDivElement> = (event) => {
    handleNodeWheelCapture(event, textContentRef.current)
  }
  const textEditingRef = React.useRef(false)
  const [textEditing, setTextEditing] = React.useState(false)
  // 面板渲染与正文双击共用实际显隐条件，隐藏后不残留双击限制。
  const isBottomPanelVisible = showBottomToolbar && (!isPlainTextNode || !textEditing)
  const textDraftRef = React.useRef<TextNodeDraft | null>(null)
  // 编辑中只保留本地草稿，失焦或显式保存时再写入节点，避免画布自动保存提交半成品。
  const handleTextDraftChange = React.useCallback((draft: TextNodeDraft) => {
    textDraftRef.current = draft
  }, [])
  // 仅让其他节点或外部输入失焦；操作区及其 Portal 浮层按节点归属识别，避免提前关闭 Skill 菜单。
  const blurActiveEditableElement = React.useCallback(() => {
    const activeElement = document.activeElement
    if (!(activeElement instanceof HTMLElement)) return
    if (nodeShellRef.current?.contains(activeElement)) return
    // React 捕获事件会穿过 Portal，但 DOM contains 不会包含下方操作区。
    if (activeElement.closest('[data-node-ui-owner]')?.getAttribute('data-node-ui-owner') === id) return
    if (
      activeElement.isContentEditable ||
      activeElement instanceof HTMLInputElement ||
      activeElement instanceof HTMLTextAreaElement ||
      activeElement instanceof HTMLSelectElement
    ) {
      activeElement.blur()
    }
  }, [id])
  // 进入正文编辑仅暂藏生成操作区，保留其打开状态及提示词，退出后继续操作。
  const startTextEditing = React.useCallback(() => {
    if (viewOnly) return
    textDraftRef.current = null
    textEditingRef.current = true
    setTextEditing(true)
  }, [viewOnly])
  // 操作区或 Try 实际显示时静默阻止正文双击；显式编辑入口仍沿用原行为。
  const handleTextPreviewDoubleClick = React.useCallback(() => {
    if (isBottomPanelVisible || nodeShellRef.current?.querySelector('[data-canvas-try-actions]')) return
    startTextEditing()
  }, [isBottomPanelVisible, startTextEditing])
  const commitTextEditing = useCommitTextEditing({ textEditingRef, setTextEditing, textDraftRef, updateNodeData, id })
  React.useEffect(() => {
    // 添加到会话和发送都同步收齐最新草稿，随后由调用方等待保存。
    // 外部操作只提交明确指定的节点。
    const flush = (event: Event) => {
      if ((event as CustomEvent<{ nodeId: string }>).detail.nodeId === id) commitTextEditing()
    }
    window.addEventListener(FLUSH_TEXT_EDIT_EVENT, flush)
    return () => window.removeEventListener(FLUSH_TEXT_EDIT_EVENT, flush)
  }, [id, commitTextEditing])

  // Try 可从未选中节点点击，先建立单选以保持操作区和编辑器的选区一致。
  function selectTextNodeForAction() {
    const state = useRFStore.getState()
    const changes = state.nodes.flatMap(node => {
      const nextSelected = node.id === id && node.selectable !== false
      return node.selected === nextSelected ? [] : [{ id: node.id, type: 'select' as const, selected: nextSelected }]
    })
    if (changes.length) state.onNodesChange(changes)
  }
  return {
    nodeShellRef, blurActiveEditableElement, textContentRef, handleTextWheelCapture,
    textEditing, isBottomPanelVisible, handleTextDraftChange, handleTextPreviewDoubleClick,
    startTextEditing, commitTextEditing, selectTextNodeForAction,
  }
}
