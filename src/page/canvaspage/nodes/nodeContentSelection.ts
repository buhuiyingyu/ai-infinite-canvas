// 为原生音频控件等不可拖动的交互区补充节点选中，保留 React Flow 的组合键多选语义。
import type { MouseEvent, PointerEvent } from 'react'
import { useRFStore } from '@/stores/canvasStore'

// 交互区标记 nodrag 后，按下主键时主动更新当前节点选区。
export function selectNodeFromContent(nodeId: string, viewOnly: boolean, event: PointerEvent<HTMLElement>) {
  if (viewOnly || event.button !== 0) return
  const multiSelect = event.metaKey || event.ctrlKey || event.shiftKey
  const state = useRFStore.getState()
  const changes = state.nodes.flatMap((node) => {
    // 配置禁止选中的节点若残留选中态，按原视频规则从选区清理。
    if (node.selectable === false) {
      return node.selected ? [{ id: node.id, type: 'select' as const, selected: false }] : []
    }
    const nextSelected = node.id === nodeId
      ? (multiSelect ? !node.selected : true)
      : (multiSelect ? Boolean(node.selected) : false)
    return node.selected === nextSelected ? [] : [{ id: node.id, type: 'select' as const, selected: nextSelected }]
  })
  if (changes.length) state.onNodesChange(changes)
}

// 组合键已在按下时处理选区，阻止后续鼠标事件再交给画布切换一次。
export function stopNodeContentModifierEvent(event: MouseEvent<HTMLElement>) {
  if (event.metaKey || event.ctrlKey || event.shiftKey) event.stopPropagation()
}
