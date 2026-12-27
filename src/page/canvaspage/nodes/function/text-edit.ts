import {
  buildTextNodeRichTextPatch,
  hasTextNodeDraftChanges,
  type TextNodeDraft
} from '@/page/canvaspage/nodes/taskNode/textNodeContent'
import React from 'react'
import { getTextNodeSize } from '@/page/canvaspage/nodeSizes'
import { useRFStore } from '@/stores/canvasStore'
import type { NodeActionModule } from './types'
import { useUIStore } from '@/stores/uiStore'

export const FLUSH_TEXT_EDIT_EVENT = 'aideaon:flush-text-edit'

// 提交当前文本编辑并等待现有卡片包保存完成；切换画布、删除节点或保存失败时禁止继续引用。
export async function saveTextNodeChanges(nodeIds: string[]): Promise<void> {
  if (!nodeIds.length) return
  const before = useUIStore.getState()
  const projectId = before.currentProject?.id
  const flowId = before.currentFlow.id
  if (!projectId || !flowId || before.viewOnly) throw new Error('当前画布不可保存文本')
  for (const nodeId of nodeIds) window.dispatchEvent(new CustomEvent(FLUSH_TEXT_EDIT_EVENT, { detail: { nodeId } }))
  const save = (window as Window & { silentSaveProject?: () => Promise<void> }).silentSaveProject
  if (!save) throw new Error('画布保存尚未就绪')
  await save()
  const current = useUIStore.getState()
  if (current.currentProject?.id !== projectId || current.currentFlow.id !== flowId || current.viewOnly) throw new Error('画布已切换，已停止添加文本引用')
  if (current.isDirty) throw new Error('文本尚未保存成功，请重试')
  if (nodeIds.some(id => !useRFStore.getState().nodes.some(node => node.id === id && node.data.kind === 'text'))) throw new Error('文本节点已不存在')
}

export const editTextAction: NodeActionModule = {
  // 鼠标按下时保留文本编辑焦点，避免工具栏抢走输入位置。
  onMouseDown: event => event.preventDefault(),
  execute(context) {
    if (!context.commands?.editText) throw new Error('当前节点不支持文本编辑')
    return context.commands.editText()
  },
}

export type UseCommitTextEditingOptions = {
  textEditingRef: React.RefObject<boolean>
  setTextEditing: React.Dispatch<React.SetStateAction<boolean>>
  textDraftRef: React.RefObject<TextNodeDraft | null>
  updateNodeData: (id: string, patch: Record<string, unknown>) => void
  id: string
}

// 失焦或显式提交时将本地草稿一次写入节点并立即保存；编辑期间不写入画布持久化状态。
export function useCommitTextEditing(options: UseCommitTextEditingOptions) {
  const { textEditingRef, setTextEditing, textDraftRef, updateNodeData, id } = options
  return React.useCallback(() => {
    if (!textEditingRef.current) return
    textEditingRef.current = false
    setTextEditing(false)
    const draft = textDraftRef.current
    if (!draft) return
    const current = useRFStore.getState().nodes.find(node => node.id === id)
    if (current && hasTextNodeDraftChanges(draft, current.data)) updateNodeData(id, buildTextNodeRichTextPatch(draft, current.data))
    const save = (window as Window & { silentSaveProject?: () => Promise<void> }).silentSaveProject
    // 保存入口负责错误提示并保留 dirty，编辑退出不清空失败内容。
    if (useUIStore.getState().isDirty) void save?.().catch(() => {})
  }, [id, updateNodeData])
}

// 等 React Flow 写入结束尺寸后通过画布统一入口保存，失败提示和 dirty 由保存器维护。
export function saveTextNodeResize(): void {
  // onResizeEnd 先于 React Flow 的结束 dimensions 事件，微任务保证保存读到最终尺寸。
  queueMicrotask(() => {
    const ui = useUIStore.getState()
    if (ui.viewOnly || !ui.isDirty) return
    const save = (window as Window & { silentSaveProject?: () => Promise<void> }).silentSaveProject
    void save?.().catch(() => {})
  })
}

// 响应文本节点的方向键尺寸调整，记录一次撤销并保存最终尺寸。
export function resizeTextNodeByArrow(id: string, key: string, width: number, height: number): void {
  const size = getTextNodeSize({
    width: width + (key === 'ArrowRight' ? 16 : key === 'ArrowLeft' ? -16 : 0),
    height: height + (key === 'ArrowDown' ? 16 : key === 'ArrowUp' ? -16 : 0),
  })
  if (size.w === width && size.h === height) return
  const onNodesChange = useRFStore.getState().onNodesChange
  const dimensions = { width: size.w, height: size.h }
  onNodesChange([{ id, type: 'dimensions', dimensions, setAttributes: true, resizing: true }])
  onNodesChange([{ id, type: 'dimensions', dimensions, resizing: false }])
  saveTextNodeResize()
}
