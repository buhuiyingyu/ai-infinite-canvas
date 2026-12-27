import { getBezierPath, type EdgeProps } from '@xyflow/react'
import { useEdgeBoundaryPoints } from './edgeVisualAnchors'
import { TypedEdgeView } from './TypedEdgeView'

// 将曲线显示端点贴合节点边缘，流光和命中沿用同一路径，端口身份与删除动作不变。
export default function TypedEdge(props: EdgeProps) {
  const { source, target } = useEdgeBoundaryPoints(props)

  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX: source.x,
    sourceY: source.y,
    sourcePosition: props.sourcePosition,
    targetX: target.x,
    targetY: target.y,
    targetPosition: props.targetPosition,
    curvature: 0.35,
  })

  return <TypedEdgeView edge={props} prefix="typed-edge" path={edgePath} labelX={labelX} labelY={labelY} />
}
