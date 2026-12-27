// 统一计算节点边缘、中心吸附位置与校准线，复用运行态尺寸和绝对坐标。
import type { Node } from '@xyflow/react'
import { getNodeAbsPosition, getNodeSize } from './utils/nodeBounds'
import { NODE_HEADER_H } from './nodeSizes'

export type CanvasGuides = { vx?: number; hy?: number; cx?: number; cy?: number; rx?: number; by?: number }
type Anchor = keyof CanvasGuides
export type AlignmentIndex = { coordinates: Record<Anchor, number[]>; nodesById: Map<string, Node> }
const horizontalAnchors: Anchor[] = ['vx', 'cx', 'rx']
const verticalAnchors: Anchor[] = ['hy', 'cy', 'by']
// 拖动网格为 16，阈值取半格，避免目标处于两个网格点正中时永远无法吸附。
const SNAP_THRESHOLD = 8

// 在有序坐标中查找阈值内最近的参考线；等距时保留较小坐标。
export function findNearestWithin(sorted: number[], value: number, threshold: number): number | undefined {
  let lo = 0
  let hi = sorted.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (sorted[mid] < value) lo = mid + 1
    else hi = mid
  }
  const candA = lo > 0 ? sorted[lo - 1] : undefined
  const candB = lo < sorted.length ? sorted[lo] : undefined
  const da = candA === undefined ? Number.POSITIVE_INFINITY : Math.abs(candA - value)
  const db = candB === undefined ? Number.POSITIVE_INFINITY : Math.abs(candB - value)
  const best = da <= db ? candA : candB
  const dist = da <= db ? da : db
  return dist <= threshold ? best : undefined
}

// 顶部以正文卡片上沿为准，跳过普通任务名称行；其余锚点及组内绝对坐标沿用原算法。
function getNodeAnchors(node: Node, nodesById: Map<string, Node>): Record<Anchor, number> {
  const position = getNodeAbsPosition(node, nodesById)
  const size = getNodeSize(node)
  // TaskNode 的名称行占据外框顶部；Entity 和组名位于框外，不能再加此偏移。
  const contentTop = node.type === 'taskNode' && node.data.kind !== 'entity' ? NODE_HEADER_H : 0
  return { vx: position.x, cx: position.x + size.w / 2, rx: position.x + size.w,
    hy: position.y + contentTop, cy: position.y + size.h / 2, by: position.y + size.h }
}

// 拖动开始时冻结六类对齐坐标，排除选中节点及随父组一起移动的后代。
export function buildAlignmentIndex(nodes: Node[], excludeIds: Set<string>): AlignmentIndex {
  const nodesById = new Map(nodes.map(node => [node.id, node]))
  const coordinates: Record<Anchor, number[]> = { vx: [], cx: [], rx: [], hy: [], cy: [], by: [] }
  for (const node of nodes) {
    let ancestor: Node | undefined = node
    const visited = new Set<string>()
    while (ancestor && !excludeIds.has(ancestor.id) && !visited.has(ancestor.id)) {
      visited.add(ancestor.id)
      ancestor = ancestor.parentId ? nodesById.get(ancestor.parentId) : undefined
    }
    if (node.hidden || ancestor) continue
    const anchors = getNodeAnchors(node, nodesById)
    for (const key of [...horizontalAnchors, ...verticalAnchors]) coordinates[key].push(anchors[key])
  }
  for (const values of Object.values(coordinates)) values.sort((a, b) => a - b)
  return { coordinates, nodesById }
}

// 按同类锚点查询参考线，吸附后仅显示实际重合的线，避免冲突候选误导用户。
export function findAlignmentGuides(node: Node, index: AlignmentIndex, threshold: number): CanvasGuides {
  const anchors = getNodeAnchors(node, index.nodesById)
  const guides: CanvasGuides = {}
  for (const key of [...horizontalAnchors, ...verticalAnchors]) {
    const coordinate = findNearestWithin(index.coordinates[key], anchors[key], threshold)
    if (coordinate !== undefined) guides[key] = coordinate
  }
  return guides
}

// 每轴只采用距离最近的同类锚点；等距时按左／上、中心、右／下的顺序稳定选择。
function findSnapOffset(keys: Anchor[], anchors: Record<Anchor, number>, index: AlignmentIndex): number {
  let offset = 0
  let distance = Number.POSITIVE_INFINITY
  for (const key of keys) {
    const target = findNearestWithin(index.coordinates[key], anchors[key], SNAP_THRESHOLD)
    if (target === undefined) continue
    const candidate = target - anchors[key]
    if (Math.abs(candidate) < distance) {
      offset = candidate
      distance = Math.abs(candidate)
    }
  }
  return offset
}

// 统一返回吸附位置及对应虚线；沿用组和组内节点不参与全局吸附的既有约束。
export function resolveNodeAlignment(node: Node, index: AlignmentIndex): { position: Node['position']; guides: CanvasGuides } {
  if (node.type === 'groupNode' || node.parentId) {
    return { position: node.position, guides: findAlignmentGuides(node, index, 5) }
  }
  const anchors = getNodeAnchors(node, index.nodesById)
  const position = {
    x: node.position.x + findSnapOffset(horizontalAnchors, anchors, index),
    y: node.position.y + findSnapOffset(verticalAnchors, anchors, index),
  }
  // 仅容忍浮点运算误差；不能把尚未吸附的附近候选也画成已对齐线。
  return { position, guides: findAlignmentGuides({ ...node, position }, index, 0.001) }
}
