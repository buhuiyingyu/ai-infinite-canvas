// 绘制贴合节点边缘的拖线预览；候选端口由画布原有命中逻辑提供，本组件只读取。
import { getBezierPath, useInternalNode, type Connection, type ConnectionLineComponentProps, type Position, type XYPosition } from '@xyflow/react'
import { nodeBoundaryPoint } from './edgeVisualAnchors'

type SnapPreviewTarget = { el: HTMLElement; connection: Connection; flow: XYPosition }

// 正反向拖线均保留实际端口身份，只将有效吸附点和起点的绘制坐标移到节点侧边。
export function MagneticConnectionPreview({ snapTarget, ...props }: ConnectionLineComponentProps & { snapTarget: SnapPreviewTarget | null }) {
  const targetId = snapTarget
    ? (snapTarget.connection.source === props.fromNode.id ? snapTarget.connection.target : snapTarget.connection.source)
    : props.toNode?.id
  const targetNode = useInternalNode(targetId ?? '')
  const source = nodeBoundaryPoint({ x: props.fromX, y: props.fromY }, props.fromPosition, props.fromNode)
  const targetPosition = (snapTarget?.el.getAttribute('data-handle-position') as Position | null) ?? props.toPosition
  const target = nodeBoundaryPoint(
    snapTarget?.flow ?? { x: props.toX, y: props.toY },
    targetPosition,
    snapTarget || props.connectionStatus === 'valid' ? targetNode : undefined,
  )
  const [path] = getBezierPath({
    sourceX: source.x, sourceY: source.y, sourcePosition: props.fromPosition,
    targetX: target.x, targetY: target.y, targetPosition,
    curvature: 0.35,
  })
  return <g className="tc-connection-line">
    <path className="tc-connection-line__path" d={path} style={props.connectionLineStyle} fill="none" />
    {snapTarget && <circle cx={target.x} cy={target.y} r={4} fill={String(props.connectionLineStyle?.stroke || '#4953f8')} opacity={0.9} />}
  </g>
}
