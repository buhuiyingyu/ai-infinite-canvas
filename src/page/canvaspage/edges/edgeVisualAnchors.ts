// 将左右连线的显示端点投影到节点边缘，不修改实际端口、命中范围或连接数据。
import { Position, useInternalNode, type EdgeProps, type InternalNode, type XYPosition } from '@xyflow/react'

// 使用 React Flow 测得的绝对位置处理分组和缩放；未测量或非左右端口保留原坐标。
export function nodeBoundaryPoint(point: XYPosition, position: Position, node: InternalNode | undefined | null): XYPosition {
  if (!node || (position !== Position.Left && position !== Position.Right)) return point
  if (position === Position.Right && node.measured.width === undefined) return point
  return {
    x: node.internals.positionAbsolute.x + (position === Position.Right ? node.measured.width! : 0),
    y: point.y,
  }
}

// 两类连线订阅同样的节点测量值，仅投影显示端点，避障仍使用原始端口坐标。
export function useEdgeBoundaryPoints(props: EdgeProps) {
  const sourceNode = useInternalNode(props.source)
  const targetNode = useInternalNode(props.target)
  return {
    source: nodeBoundaryPoint({ x: props.sourceX, y: props.sourceY }, props.sourcePosition, sourceNode),
    target: nodeBoundaryPoint({ x: props.targetX, y: props.targetY }, props.targetPosition, targetNode),
  }
}
