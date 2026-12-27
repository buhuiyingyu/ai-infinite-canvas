// 计算组内普通成员的相对位置和可见尺寸，不修改节点、组框或画布历史。
import type { Edge, Node } from '@xyflow/react'
import { CANVAS_GRID_GAP, getCanvasGridTracks } from './canvasPlacement'
import { getNodeSize, type NodeRect } from './utils/nodeBounds'

export type GroupArrangeDirection = 'grid' | 'column' | 'flow'

// 组内按原行、列顺序排版，容忍一像素以内的测量偏差。
function compareByRow(a: Node, b: Node): number {
  const dy = (a.position?.y ?? 0) - (b.position?.y ?? 0)
  if (Math.abs(dy) > 1) return dy
  const dx = (a.position?.x ?? 0) - (b.position?.x ?? 0)
  return Math.abs(dx) > 1 ? dx : a.id.localeCompare(b.id)
}

// 同组成员共用原点，流程起点和同层分支直接按相对横坐标排序。
function compareByColumn(a: Node, b: Node): number {
  return (a.position?.x || 0) - (b.position?.x || 0)
    || (a.position?.y || 0) - (b.position?.y || 0)
    || String(a.data?.label || a.id).localeCompare(String(b.data?.label || b.id))
}

// 仅处理目标之间的连线。每个起点独立成列，汇合节点归先到达的列，最后补齐无起点的环。
function buildFlowColumns(nodes: Node[], edges: readonly Edge[]): Node[][] {
  const byId = new Map(nodes.map(node => [node.id, node]))
  const outgoing = new Map<Node, Set<Node>>()
  const incoming = new Set<Node>()
  for (const edge of edges) {
    const source = byId.get(edge.source)
    const target = byId.get(edge.target)
    if (!source || !target || source === target) continue
    const next = outgoing.get(source) ?? new Set<Node>()
    next.add(target)
    outgoing.set(source, next)
    incoming.add(target)
  }

  // 先处理所有起点，再按横向顺序补齐未访问的节点。
  const ordered = nodes.sort((a, b) => Number(incoming.has(a)) - Number(incoming.has(b)) || compareByColumn(a, b))
  const columns: Node[][] = []
  const visited = new Set<Node>()
  for (const start of ordered) {
    if (visited.has(start)) continue
    // 用列本身作为广度优先队列，入列时即去重。
    const column = [start]
    visited.add(start)
    for (let i = 0; i < column.length; i++) {
      const next = outgoing.get(column[i])
      if (!next) continue
      for (const target of [...next].sort(compareByColumn)) {
        if (visited.has(target)) continue
        visited.add(target)
        column.push(target)
      }
    }
    columns.push(column)
  }
  return columns
}

// 仅为参与排列的直属成员生成外框，未选成员仍由调用方纳入组框测量。
export function planGroupLayout(
  members: readonly Node[],
  edges: readonly Edge[],
  direction: GroupArrangeDirection,
  padding: number,
  nodeIds?: readonly string[],
): Map<string, NodeRect> {
  const selected = nodeIds?.length ? new Set(nodeIds) : null
  const targets = members.filter(node => !selected || selected.has(node.id))
  const layout = new Map<string, NodeRect>()
  if (targets.length < 2) return layout
  targets.sort(compareByRow)

  if (direction === 'grid') {
    const columns = Math.ceil(Math.sqrt(targets.length))
    const sizes = targets.map(node => getNodeSize(node))
    const { colOffsets, rowOffsets } = getCanvasGridTracks(sizes, columns, CANVAS_GRID_GAP, padding)
    targets.forEach((node, i) => {
      layout.set(node.id, { x: colOffsets[i % columns], y: rowOffsets[Math.floor(i / columns)], ...sizes[i] })
    })
    return layout
  }

  const columns = direction === 'flow' ? buildFlowColumns(targets, edges) : [targets]
  let x = padding
  for (const column of columns) {
    let y = padding
    let width = 0
    for (const node of column) {
      const { w, h } = getNodeSize(node)
      layout.set(node.id, { x, y, w, h })
      y += h + CANVAS_GRID_GAP
      width = Math.max(width, w)
    }
    x += width + CANVAS_GRID_GAP
  }
  return layout
}
