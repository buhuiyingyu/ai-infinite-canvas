// 选区遮罩和组背景保留拖动手势，悬停时透过这两层查找已有连线热区。
import type { MouseEvent } from 'react'
import { useUIStore } from '@/stores/uiStore'

// 只检查指针下方的元素，普通卡片及其控件会遮挡下层连线。
function findCoveredEdge(x: number, y: number) {
  for (const element of document.elementsFromPoint(x, y)) {
    if (element.matches('.react-flow__node:not(.react-flow__node-groupNode)')) break
    const edge = element.closest('.react-flow__edge')
    if (edge) return edge.getAttribute('data-id')
  }
  return null
}

// 原生连线和剪刀沿用各自的进出事件，补齐同一块遮罩内从连线移向空白时缺失的离开事件。
export function updateCoveredEdgeHover({ target, buttons, clientX, clientY }: MouseEvent) {
  const { hoveredEdgeId, hoverEdge, unhoverEdgeSoon } = useUIStore.getState()
  if (!(target instanceof Element) || (hoveredEdgeId && target.closest('[data-edge-disconnect]'))) return
  if (buttons) {
    if (hoveredEdgeId) hoverEdge(null)
    return
  }
  if (target.matches('.react-flow__nodesselection-rect, .tc-group-node__shell')) {
    const id = findCoveredEdge(clientX, clientY)
    if (id) return hoverEdge(id)
  }
  if (hoveredEdgeId && !target.closest('.react-flow__edge')) unhoverEdgeSoon()
}
