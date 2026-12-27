import type { EdgeProps } from '@xyflow/react'
import { useEdgeBoundaryPoints } from './edgeVisualAnchors'
import { TypedEdgeView } from './TypedEdgeView'
import { useOrthEdgeObstacles, type OrthEdgeObstacle } from '@/page/canvaspage/CanvasRenderContext'

function orthPathAvoid(
  sx: number,
  sy: number,
  tx: number,
  ty: number,
  obstacles: readonly OrthEdgeObstacle[],
) {
  const dir = sx < tx ? 1 : -1
  const steps = [0, 1, -1, 2, -2, 3, -3]
  const blockedVertical = (mx: number, y1: number, y2: number) => {
    const top = Math.min(y1, y2)
    const bottom = Math.max(y1, y2)
    for (const ob of obstacles) {
      if (mx >= ob.x && mx <= ob.x + ob.w) {
        const oy1 = ob.y, oy2 = ob.y + ob.h
        if (!(bottom < oy1 || top > oy2)) return true
      }
    }
    return false
  }
  const centerX = Math.round((sx + tx) / 2)
  // Single-bend try
  for (const s of steps) {
    const mx = centerX + s * 40 * dir
    if (!blockedVertical(mx, sy, ty)) {
      const d1 = `M ${sx},${sy} L ${mx},${sy} L ${mx},${ty} L ${tx},${ty}`
      return [d1, mx, Math.round((sy + ty) / 2)] as const
    }
  }
  // Multi-bend: find two clear verticals near source/target
  let mx1: number | null = null
  let mx2: number | null = null
  for (const s of steps) { const cand = sx + s * 60 * dir; if (!blockedVertical(cand, sy, ty)) { mx1 = cand; break } }
  for (const s of steps) { const cand = tx + s * -60 * dir; if (!blockedVertical(cand, sy, ty)) { mx2 = cand; break } }
  if (mx1 !== null && mx2 !== null) {
    const midY = Math.round((sy + ty) / 2)
    const d2 = `M ${sx},${sy} L ${mx1},${sy} L ${mx1},${midY} L ${mx2},${midY} L ${mx2},${ty} L ${tx},${ty}`
    return [d2, Math.round((mx1 + mx2) / 2), midY] as const
  }
  // Fallback straight orth
  const d = `M ${sx},${sy} L ${centerX},${sy} L ${centerX},${ty} L ${tx},${ty}`
  return [d, centerX, Math.round((sy + ty) / 2)] as const
}

// 保留原避障路线，在两端补齐到节点边缘的显示线段，流光、命中和删除入口继续共用路径。
export default function OrthTypedEdge(props: EdgeProps) {
  const obstacles = useOrthEdgeObstacles()
  const { source, target } = useEdgeBoundaryPoints(props)
  // 调整两端的水平线段避开其他节点，忽略连线自己的起点和终点。
  const ignore = new Set([props.source, props.target])
  const intersectsH = (y: number, x1: number, x2: number) => {
    const minX = Math.min(x1, x2), maxX = Math.max(x1, x2)
    for (const ob of obstacles) {
      if (ignore.has(ob.id)) continue
      const oy1 = ob.y, oy2 = ob.y + ob.h
      const ox1 = ob.x, ox2 = ob.x + ob.w
      if (y >= oy1 && y <= oy2) {
        if (!(maxX < ox1 || minX > ox2)) return true
      }
    }
    return false
  }
  let sy = props.sourceY, ty = props.targetY
  const steps = [0, 1, -1, 2, -2, 3, -3]
  for (const k of steps) { const y = props.sourceY + k * 30; if (!intersectsH(y, props.sourceX, (props.sourceX + props.targetX)/2)) { sy = y; break } }
  for (const k of steps) { const y = props.targetY + k * 30; if (!intersectsH(y, props.targetX, (props.sourceX + props.targetX)/2)) { ty = y; break } }
  const [routePath, labelX, labelY] = orthPathAvoid(props.sourceX, sy, props.targetX, ty, obstacles)
  // 避障可能调整原起止高度；只接回原端口高度和节点侧边，不改避障搜索或端口测量。
  const edgePath = `M ${source.x},${source.y} L ${props.sourceX},${props.sourceY} ${routePath.replace(/^M /, 'L ')} L ${props.targetX},${props.targetY} L ${target.x},${target.y}`

  return <TypedEdgeView edge={props} prefix="orth-typed-edge" path={edgePath} labelX={labelX} labelY={labelY} />
}
