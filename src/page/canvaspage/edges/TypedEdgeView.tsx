// 曲线与正交折线共用底线、流光和断开按钮，各自的路径算法留在连线组件中。
import { IconScissors } from '@tabler/icons-react'
import { BaseEdge, EdgeLabelRenderer, useStore, type EdgeProps } from '@xyflow/react'
import type { ReactNode } from 'react'
import { Button as ActionIcon } from '@/components/AppButton'
import { useRFStore } from '@/stores/canvasStore'
import { useUIStore } from '@/stores/uiStore'
import type { XY } from '../utils/nodeBounds'
import { edgeStyle } from './edgeStyle'
import { EdgeFlowHighlight } from './EdgeFlowHighlight'

type TypedEdgeViewProps = {
  edge: EdgeProps
  prefix: 'typed-edge' | 'orth-typed-edge'
  path: string
  labelX: number
  labelY: number
}

// 剪刀随连线标签在节点下方绘制，仅在悬停时订阅缩放，抵消视口对按钮尺寸的影响。
function EdgeButtonLayer({ anchor, children }: { anchor: XY; children: ReactNode }) {
  const zoom = useStore(state => state.transform[2])
  return (
    <EdgeLabelRenderer>
      <div className="nodrag nopan absolute origin-top-left pointer-events-none"
        style={{ left: anchor.x, top: anchor.y, transform: `scale(${1 / zoom})` }}>
        {children}
      </div>
    </EdgeLabelRenderer>
  )
}

// 底线与流光使用同一路径。悬停时在锚点居中显示红色剪刀，透明按钮保留 20×20px 点击区域。
export function TypedEdgeView({ edge, prefix, path, labelX, labelY }: TypedEdgeViewProps) {
  const deleteEdge = useRFStore(s => s.deleteEdge)
  const viewOnly = useUIStore(s => s.viewOnly)
  const showDelete = useUIStore(s => s.hoveredEdgeId === edge.id)

  return (
    <>
      <BaseEdge
        className={`${prefix}-path`}
        id={edge.id}
        path={path}
        style={{ ...edgeStyle, ...edge.style }}
        markerEnd={edge.markerEnd}
        markerStart={edge.markerStart}
        interactionWidth={edge.interactionWidth}
      />
      {edge.animated && <EdgeFlowHighlight path={path} />}
      {!viewOnly && showDelete && (
        <EdgeButtonLayer anchor={{ x: labelX, y: labelY }}>
          <div
            data-edge-disconnect
            onMouseEnter={() => useUIStore.getState().hoverEdge(edge.id)}
            onMouseLeave={() => useUIStore.getState().unhoverEdgeSoon()}
            className={`${prefix}-label absolute grid pointer-events-auto`}
            style={{ transform: 'translate(-50%, -50%)' }}
          >
            <ActionIcon
              size="icon-sm"
              variant="destructive"
              aria-label="断开连线"
              onPointerDown={event => {
                event.preventDefault()
                event.stopPropagation()
              }}
              onClick={event => {
                event.preventDefault()
                event.stopPropagation()
                useUIStore.getState().hoverEdge(null)
                deleteEdge(edge.id)
              }}
              className={`${prefix}-delete size-[20px] bg-transparent hover:bg-transparent dark:bg-transparent dark:hover:bg-transparent`}
            >
              <IconScissors className={`${prefix}-delete-icon`} size={14} />
            </ActionIcon>
          </div>
        </EdgeButtonLayer>
      )}
    </>
  )
}
