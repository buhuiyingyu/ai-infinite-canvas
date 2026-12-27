import type { Node, Transform } from '@xyflow/react'
import { estimateNodeRenderSize } from '@/page/canvaspage/nodeSizes'

export type XY = { x: number; y: number }
export type NodeSize = { w: number; h: number }
export type NodeRect = { x: number; y: number; w: number; h: number }

// 将画布锚点换算成相对渲染层的像素坐标，固定大小的按钮在换算后再加屏幕偏移。
export function toCanvasViewportPoint({ x, y }: XY, [tx, ty, zoom]: Transform): XY {
  return { x: tx + x * zoom, y: ty + y * zoom }
}

type NodeLikeWithOptionalRuntimeFields = Node & {
  measured?: { width?: unknown; height?: unknown }
  width?: unknown
  height?: unknown
  style?: { width?: unknown; height?: unknown }
  parentId?: unknown
  parentNode?: unknown
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function parseNumeric(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string') {
    const n = Number.parseFloat(value)
    if (Number.isFinite(n)) return n
  }
  return undefined
}

function fallbackSizeForNode(node: Node): NodeSize {
  const type = String(node.type || '')
  const data = isRecord(node.data) ? node.data : {}
  const kind = String(data.kind || '')
  if (type === 'taskNode') {
    return estimateNodeRenderSize({ kind, data })
  }
  if (type === 'groupNode') return { w: 240, h: 160 }
  if (type === 'ioNode') return { w: 104, h: 36 }
  return { w: 220, h: 120 }
}

export function getNodeSize(node: Node, fallback?: NodeSize): NodeSize {
  const runtimeNode = node as NodeLikeWithOptionalRuntimeFields

  const measuredW =
    typeof runtimeNode.measured?.width === 'number' && Number.isFinite(runtimeNode.measured.width)
      ? runtimeNode.measured.width
      : undefined
  const measuredH =
    typeof runtimeNode.measured?.height === 'number' && Number.isFinite(runtimeNode.measured.height)
      ? runtimeNode.measured.height
      : undefined

  const widthProp = typeof runtimeNode.width === 'number' && Number.isFinite(runtimeNode.width) ? runtimeNode.width : undefined
  const heightProp = typeof runtimeNode.height === 'number' && Number.isFinite(runtimeNode.height) ? runtimeNode.height : undefined


  const styleW = parseNumeric(runtimeNode.style?.width)
  const styleH = parseNumeric(runtimeNode.style?.height)

  const w = measuredW ?? widthProp ?? styleW
  const h = measuredH ?? heightProp ?? styleH
  if (w !== undefined && h !== undefined) return { w, h }
  const resolvedFallback = fallback ?? fallbackSizeForNode(node)
  return { w: w ?? resolvedFallback.w, h: h ?? resolvedFallback.h }
}

export function getNodeAbsPosition(node: Node, nodesById: Map<string, Node>): XY {
  const visiting = new Set<string>()

  const resolve = (cur: Node): XY => {
    const runtimeNode = cur as NodeLikeWithOptionalRuntimeFields
    const id = typeof cur?.id === 'string' ? cur.id : ''
    if (id) {
      if (visiting.has(id)) return { x: cur.position?.x || 0, y: cur.position?.y || 0 }
      visiting.add(id)
    }

    const base = { x: cur.position?.x || 0, y: cur.position?.y || 0 }
    const parentId =
      typeof runtimeNode.parentId === 'string'
        ? runtimeNode.parentId
        : typeof runtimeNode.parentNode === 'string'
          ? runtimeNode.parentNode
          : null
    if (!parentId) return base
    const parent = nodesById.get(parentId)
    if (!parent) return base
    const p = resolve(parent)
    return { x: p.x + base.x, y: p.y + base.y }
  }

  return resolve(node)
}

export function getNodeAbsRect(node: Node, nodesById: Map<string, Node>): NodeRect {
  const pos = getNodeAbsPosition(node, nodesById)
  const size = getNodeSize(node)
  return { x: pos.x, y: pos.y, w: size.w, h: size.h }
}

// 单次扫描合并同一坐标系内的外框，成员筛选由调用入口决定。空批次沿用原点零尺寸。
export function getRectBounds(rects: readonly NodeRect[]): NodeRect {
  if (!rects.length) return { x: 0, y: 0, w: 0, h: 0 }
  let x = Infinity, y = Infinity, right = -Infinity, bottom = -Infinity
  for (const rect of rects) {
    x = Math.min(x, rect.x)
    y = Math.min(y, rect.y)
    right = Math.max(right, rect.x + rect.w)
    bottom = Math.max(bottom, rect.y + rect.h)
  }
  return { x, y, w: right - x, h: bottom - y }
}
