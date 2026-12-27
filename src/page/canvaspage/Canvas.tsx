// 组装主画布的 React Flow 视图，协调节点显示、选区、连线、视口及浮层交互。
import React, { useCallback, useEffect, useMemo, useRef } from 'react'
import {
  ReactFlow, Background, useReactFlow, ConnectionLineType, ReactFlowProvider,
  type NodeTypes, type EdgeTypes, type Edge as FlowEdge, type Node as FlowNode, type NodeMouseHandler, type OnNodeDrag,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'

import { CANVAS_MEDIA_UPLOAD_POLICY } from '@/lib/assets/mediaUploadPolicies'
import { useCanvasNodeDrag } from './useCanvasNodeDrag'
import { useCanvasNodeStacking } from './useCanvasNodeStacking'
import { useCanvasImageResources } from './useCanvasImageResources'
import { useCanvasConnections } from './useCanvasConnections'
import { useCanvasGroupActions } from './useCanvasGroupActions'
import { useCanvasMediaInput } from './useCanvasMediaInput'
import { useCanvasViewport } from './useCanvasViewport'
import { useCanvasSelection } from './useCanvasSelection'
import CanvasInsertMenu from './components/CanvasInsertMenu'
import { canvasColors } from '@/lib/canvas-colors'
import { CanvasGroupPreview } from './components/CanvasGroupPreview'
import CanvasToolbar from './components/CanvasToolbar'
import CanvasEmptyState from './components/CanvasEmptyState'
import { CanvasAlignmentGuides } from './components/CanvasAlignmentGuides'
import TaskNode from './nodes/TaskNode'
import IONode from './nodes/IONode'
import GroupNode from './nodes/GroupNode'
import { JobNode } from './nodes/JobNode'
import { GroupActionExecutorContext } from './nodes/GroupActionExecutorContext'
import { useRFStore } from '@/stores/canvasStore'
import TypedEdge from './edges/TypedEdge'
import OrthTypedEdge from './edges/OrthTypedEdge'
import { getCanvasEdgeOpacity, readCanvasEdgeRelationship } from './edges/edgeRelationship'
import { updateCoveredEdgeHover } from './edges/edgeHover'
import { useUIStore } from '@/stores/uiStore'
import { useInsertMenuStore } from '@/stores/insertMenuStore'
import { CanvasNodeContextMenu, useCanvasNodeContextMenu } from './components/CanvasNodeContextMenu'
import { getMediaUploadAccept } from '@/lib/assets/mediaValidation'
import { getNodeAbsPosition, getNodeSize } from './utils/nodeBounds'
import { CanvasRenderContext, OrthEdgeObstaclesContext, type OrthEdgeObstacle } from './CanvasRenderContext'
import { getCachedCanvasGraph } from '@/lib/flows/flowGraphAdapter'
import type { GraphAction } from './graphDocument'

// 画布级菜单只负责展示，只有可见的直接动作进入执行分支。
function isExecutableGraphAction(action: GraphAction): action is GraphAction & { type: 'action'; behavior: 'execute'; executor: 'api' | 'client'; actionId: string } {
  return action.visible !== false && action.type === 'action'
}

const NODE_TYPES = Object.freeze({
  taskNode: TaskNode,
  ioNode: IONode,
  groupNode: GroupNode,
  jobNode: JobNode,
}) as unknown as NodeTypes

const EDGE_TYPES = Object.freeze({
  typed: TypedEdge,
  orth: OrthTypedEdge,
}) as unknown as EdgeTypes

type CanvasInnerProps = {
  className?: string
}

type CanvasStyle = React.CSSProperties & Record<'--tc-spotlight-grid-color' | '--tc-spotlight-radius', string>
const MIN_ZOOM = 0.1
const MAX_ZOOM = 8

// 根据包含组成员的展示选区计算流光，不改变 React Flow 的连线选择和删除范围。
function useCanvasViewEdges(edges: FlowEdge[], dragging: boolean, viewportMoving: boolean,
  selectedIds: ReadonlySet<string>, heavySelectionActive: boolean) {
  const edgeRoute = useUIStore(s => s.edgeRoute)
  const shouldHighlightSelectedEdges = selectedIds.size > 0
  const dragViewEdges = useMemo(() => {
    const base = edges
    const needsDragRewrite = base.some((edge) => edge.type !== 'typed' || edge.interactionWidth == null)
    if (!needsDragRewrite) return base
    return base.map((edge) => ({
      ...edge,
      type: 'typed' as const,
      interactionWidth: edge.interactionWidth ?? 40,
    }))
  }, [edges])
  const viewEdges = useMemo(() => {
    if (dragging || viewportMoving) {
      return dragViewEdges
    }
    const base = edges
    const displayRouteType: FlowEdge['type'] = edgeRoute === 'orth' ? 'orth' : 'typed'
    const routed = base.map((edge) => {
      if (edge.type === displayRouteType && edge.interactionWidth != null) {
        return edge
      }
      return {
        ...edge,
        type: displayRouteType,
        interactionWidth: edge.interactionWidth ?? 40,
      }
    })
    const edgeTransition = heavySelectionActive ? 'none' : 'opacity 160ms ease'
    return routed.map((e) => {
      // 单选展示上下游，多选只强调两端都在选区内的连线。
      const active = shouldHighlightSelectedEdges && (selectedIds.size === 1
        ? selectedIds.has(e.source) || selectedIds.has(e.target)
        : selectedIds.has(e.source) && selectedIds.has(e.target))
      const relationship = readCanvasEdgeRelationship(e.data)
      return {
        ...e,
        animated: active,
        style: {
          ...(e.style || {}),
          opacity: getCanvasEdgeOpacity({
            relationship,
            connectedToSelection: active,
          }),
          ...(active ? { stroke: '#94a3b8' } : {}),
          transition: edgeTransition,
        },
      }
    })
  }, [dragViewEdges, dragging, edgeRoute, edges, heavySelectionActive, selectedIds, shouldHighlightSelectedEdges, viewportMoving])
  return viewEdges
}

// 只读限制和组拖动热区只改变视图外壳，折线避障沿用原图顺序。
function useCanvasViewNodes(nodes: FlowNode[], dragging: boolean, viewOnly: boolean) {
  // 只读画布关闭节点编辑；普通视图保留组节点拖动热区。
  const styledViewNodes = useMemo(() => {
    if (dragging && !viewOnly) {
      return nodes
    }
    return nodes.map((node) => {
      const dragHandle = node.type === 'groupNode' ? '.tc-group-node__shell' : node.dragHandle
      if (!viewOnly) {
        if (node.type === 'groupNode' && node.dragHandle !== dragHandle) {
          return {
            ...node,
            dragHandle,
          }
        }
        return node
      }

      return {
        ...node,
        dragHandle,
        draggable: false,
        selectable: false,
        focusable: false,
        connectable: false,
        style: {
          ...(node.style || {}),
          opacity: 1,
          filter: 'none',
          transition: 'opacity 160ms ease, filter 160ms ease',
        },
      }
    })
  }, [dragging, nodes, viewOnly])
  const orthEdgeObstacles = useMemo<OrthEdgeObstacle[]>(() => {
    const nodesById = new Map(styledViewNodes.map((node) => [node.id, node] as const))
    return styledViewNodes.map((node) => {
      const pos = getNodeAbsPosition(node, nodesById)
      const { w, h } = getNodeSize(node, { w: 180, h: 96 })
      return { x: pos.x, y: pos.y, w, h, id: node.id }
    })
  }, [styledViewNodes])

  return { styledViewNodes, orthEdgeObstacles }
}

// 协调画布交互、多选操作条、建组预览和单组选中态，保持业务选择顺序独立于显示顺序。
function CanvasInner({ className }: CanvasInnerProps) {
  const nodeContextMenu = useCanvasNodeContextMenu()
  const nodes = useRFStore((s) => s.nodes)
  const edges = useRFStore((s) => s.edges)
  const onEdgesChange = useRFStore((s) => s.onEdgesChange)
  const viewOnly = useUIStore(s => s.viewOnly)
  const edgeRoute = useUIStore(s => s.edgeRoute)
  const currentFlowId = useUIStore(s => s.currentFlow.id)
  const canvasGraphSchema = getCachedCanvasGraph(currentFlowId)
  const autoLayoutCanvas = useRFStore(s => s.autoLayoutAllDagVertical)
  const rf = useReactFlow()
  const openInsertMenu = useInsertMenuStore(s => s.openMenu)
  const rootRef = useRef<HTMLDivElement | null>(null)

  useCanvasImageResources()
  const {
    viewportMoving, lastPointerScreenRef, queueSpotlightPosition, setSpotlightVisible, handleMiniMapClick, handleMiniMapNodeClick,
  } = useCanvasViewport(rootRef, nodes.length)
  const {
    isConnecting, connectingType, connectingTypeName, pendingSource, mouse, setMouse, clearSnapTarget, cancelConnection,
    onConnectStart, onConnectEnd, onPaneClick, onNodeClick: handleConnectionClick, isValidConnection,
    MagneticConnectionLine, connectionLineStyle,
  } = useCanvasConnections(rootRef, nodes, edges)
  const { onDragOver, onDrop, onPaste, mediaUploadInputRef, onFilesSelected, onUpload } =
    useCanvasMediaInput(lastPointerScreenRef, cancelConnection)
  const { dragging, guides, onNodeDragStart: beginDrag, onNodeDrag, onNodeDragStop, handleNodesChange } = useCanvasNodeDrag()
  const { styledViewNodes, orthEdgeObstacles } = useCanvasViewNodes(nodes, dragging, viewOnly)
  const { orderedNodes, bringToFront } = useCanvasNodeStacking(styledViewNodes)
  const {
    selectedGroupIds, singleGroupId, heavySelectionActive, heavySelectionDragging, edgeSelectionIds,
    canvasRenderContextValue, selectionFrame, onSelectionEnd,
  } = useCanvasSelection(nodes, dragging, bringToFront)
  const { groupActionExecutor, dialogs } = useCanvasGroupActions(selectedGroupIds, singleGroupId, dragging)
  const viewEdges = useCanvasViewEdges(edges, dragging, viewportMoving, edgeSelectionIds, heavySelectionActive)

  // 起拖时只提升单独拖动的节点，框选和追加选择不重排选区内的卡片。
  const onNodeDragStart = useCallback<OnNodeDrag<FlowNode>>((event, node, draggedNodes) => {
    if (draggedNodes.length === 1 && draggedNodes[0].id === node.id) bringToFront(node.id)
    beginDrag(event, node, draggedNodes)
  }, [beginDrag, bringToFront])

  // 普通点击只置顶本次选中的卡片，保留追加选择、Alt 快捷连线和空白取消选择的原有语义。
  const onNodeClick = useCallback<NodeMouseHandler<FlowNode>>((event, node) => {
    if (!event.altKey && !event.ctrlKey && !event.metaKey && node.selectable !== false) bringToFront(node.id)
    handleConnectionClick(event, node)
  }, [bringToFront, handleConnectionClick])

  const backgroundGridColor = canvasColors.grid
  const spotlightGridColor = 'rgba(15,23,42,0.58)'
  const canvasStyle = useMemo<CanvasStyle>(() => ({
    height: '100%',
    width: '100%',
    position: 'relative',
    overflow: 'hidden',
    '--tc-spotlight-grid-color': spotlightGridColor,
    '--tc-spotlight-radius': '168px',
  }), [spotlightGridColor])
  // 新增入口使用精确操作落点；16px 网格仅约束用户拖动。
  const screenToFlow = useCallback((p: { x: number; y: number }) => rf.screenToFlowPosition ? rf.screenToFlowPosition(p, { snapToGrid: false }) : p, [rf])

  // 双击与右键单击共用空白底面入口，打开时冻结落点；节点、连线和浮层不触发新增。
  const openBlankPaneInsertMenu = useCallback((event: React.MouseEvent | MouseEvent) => {
    if (viewOnly || !(event.target instanceof Element) || !event.target.classList.contains('react-flow__pane')) return
    const position = { x: event.clientX, y: event.clientY }
    openInsertMenu({ ...position, flowPosition: screenToFlow(position) })
  }, [openInsertMenu, screenToFlow, viewOnly])

  useEffect(() => {
    if (!viewOnly) return
    const anySelected = nodes.some((n) => !!n.selected) || edges.some((e) => !!e.selected)
    if (!anySelected) return
    useRFStore.getState().clearSelection()
  }, [edges, nodes, viewOnly])

  return (
    <CanvasRenderContext.Provider value={canvasRenderContextValue}>
      <OrthEdgeObstaclesContext.Provider value={orthEdgeObstacles}>
        <div className={['tc-canvas', className].filter(Boolean).join(' ')}
          style={canvasStyle}
          data-connecting={connectingType || ''}
          data-connecting-active={(isConnecting || !!pendingSource) ? 'true' : 'false'}
          data-dragging={dragging ? 'true' : 'false'}
          data-heavy-selection={heavySelectionActive ? 'true' : 'false'}
          data-group-preview={!!selectionFrame && !viewOnly}
          data-heavy-selection-dragging={heavySelectionDragging ? 'true' : 'false'}
          data-viewport-moving={viewportMoving ? 'true' : 'false'}
          ref={rootRef}
          onMouseEnter={(e) => {
            // 鼠标进入后即记录位置，未发生 mousemove 时也能按该位置粘贴。
            lastPointerScreenRef.current = { x: e.clientX, y: e.clientY }
            queueSpotlightPosition(e.clientX, e.clientY)
            setSpotlightVisible(true)
          }}
          onMouseLeave={() => {
            lastPointerScreenRef.current = null
            useUIStore.getState().hoverEdge(null)
            clearSnapTarget()
            setSpotlightVisible(false)
          }}
          onMouseMove={(e) => {
            lastPointerScreenRef.current = { x: e.clientX, y: e.clientY }
            if (!viewOnly) updateCoveredEdgeHover(e)
            if (!viewportMoving) {
              queueSpotlightPosition(e.clientX, e.clientY)
            }
            if (isConnecting) setMouse({ x: e.clientX, y: e.clientY })
          }}
          onDrop={viewOnly ? undefined : onDrop}
          onDragOver={viewOnly ? undefined : onDragOver}
          onContextMenu={event => {
            if (event.defaultPrevented || (event.target instanceof Element && event.target.closest('input, textarea, [contenteditable="true"]'))) return
            event.preventDefault()
          }}
          onDoubleClickCapture={openBlankPaneInsertMenu}
          tabIndex={0} // 使div可以接收键盘事件
          onPaste={onPaste}
        >
          <input
            ref={mediaUploadInputRef}
            type="file"
            accept={getMediaUploadAccept(CANVAS_MEDIA_UPLOAD_POLICY)}
            multiple
            hidden
            onChange={onFilesSelected}
          />
          <GroupActionExecutorContext.Provider value={groupActionExecutor}>
            <ReactFlow className="tc-canvas__flow bg-canvas-background"
              nodes={orderedNodes}
              edges={viewEdges}
              onNodesChange={viewOnly ? undefined : handleNodesChange}
              onSelectionEnd={viewOnly ? undefined : onSelectionEnd}
              onEdgesChange={viewOnly ? undefined : onEdgesChange}
              // 拖线由 onConnectEnd 按松手坐标唯一提交，避免原生回调使用旧命中提前建边。
              connectOnClick={false}
              onEdgeMouseEnter={viewOnly ? undefined : (event, edge) => {
                if (!event.buttons) useUIStore.getState().hoverEdge(edge.id)
              }}
              onEdgeMouseLeave={viewOnly ? undefined : () => useUIStore.getState().unhoverEdgeSoon()}
              onConnectStart={viewOnly ? undefined : onConnectStart}
              onConnectEnd={viewOnly ? undefined : onConnectEnd}
              onNodeDragStart={viewOnly ? undefined : onNodeDragStart}
              onPaneClick={viewOnly ? undefined : onPaneClick}
              // React Flow 在右键未拖动时派发此回调；外层 contextmenu 已被平移逻辑阻止。
              onPaneContextMenu={viewOnly ? undefined : openBlankPaneInsertMenu}
              onNodeContextMenu={nodeContextMenu.open}
              onNodeDrag={viewOnly ? undefined : onNodeDrag}
              onNodeDragStop={viewOnly ? undefined : onNodeDragStop}
              onNodeClick={viewOnly ? undefined : onNodeClick}
              onMoveEnd={(_evt, _vp) => {
                const lastPointer = lastPointerScreenRef.current
                if (lastPointer) {
                  queueSpotlightPosition(lastPointer.x, lastPointer.y)
                }
                setSpotlightVisible(true)
              }}
              nodeTypes={NODE_TYPES}
              edgeTypes={EDGE_TYPES}
              selectionOnDrag={!viewOnly}
              selectionKeyCode={null}
              // 删除统一交给全局快捷键，避免内置 Backspace 先消费事件，而 remove 变更又被误删保护过滤。
              deleteKeyCode={null}
              // 编辑时中键和右键平移，左键拖动框选。
              panOnDrag={viewOnly ? true : [1, 2]}
              panOnScroll
              zoomOnPinch
              zoomOnScroll
              // 双击由名称编辑和空白新增入口处理，不触发 React Flow 的默认放大。
              zoomOnDoubleClick={false}
              minZoom={MIN_ZOOM}
              maxZoom={MAX_ZOOM}
              nodesDraggable={!viewOnly}
              nodesConnectable={!viewOnly}
              elementsSelectable={!viewOnly}
              proOptions={{ hideAttribution: true }}
              isValidConnection={isValidConnection}
              snapToGrid
              snapGrid={[16, 16]}
              connectionRadius={0}
              defaultEdgeOptions={{
                animated: false,
                type: edgeRoute === 'orth' ? 'orth' : 'typed',
                style: { strokeWidth: 2, strokeLinecap: 'round' },
                interactionWidth: 1,
              }}
              connectionLineComponent={MagneticConnectionLine}
              connectionLineType={ConnectionLineType.SimpleBezier}
              connectionLineStyle={connectionLineStyle}
            >
              {selectionFrame && !viewOnly && <CanvasGroupPreview {...selectionFrame} showToolbar={!dragging && !viewportMoving} />}
              <CanvasToolbar
                selectionLayout={selectionFrame}
                viewOnly={viewOnly}
                organizeDisabled={canvasGraphSchema?.canvasActions.find(action => isExecutableGraphAction(action) && action.actionId === 'auto-layout')?.enabled === false}
                onOrganize={() => {
                  // 整理使用浏览器中的实际外框尺寸；布局提交后再自适应完整结果。
                  autoLayoutCanvas()
                  setTimeout(() => rf.fitView?.({ padding: 0.2, duration: 200 }), 50)
                }}
                onUpload={onUpload}
                miniMapProps={{ pannable: true, zoomable: false, onClick: handleMiniMapClick, onNodeClick: handleMiniMapNodeClick, nodeColor: '#c4b5fd', maskColor: 'rgba(167, 139, 250, 0.15)', style: { width: 188, height: 128 } }}
              />
              <Background id="tc-canvas-grid-base" className="tc-canvas__background" gap={16} size={1} color={backgroundGridColor} bgColor="var(--canvas-background)" />
              <Background
                id="tc-canvas-grid-spotlight"
                className="tc-canvas__background tc-canvas__background--spotlight"
                gap={16}
                size={1}
                color="var(--tc-spotlight-grid-color)"
              />
            </ReactFlow>
          </GroupActionExecutorContext.Provider>
          {nodes.length === 0 && !viewOnly && <CanvasEmptyState />}
          {guides && <CanvasAlignmentGuides guides={guides} />}
          {nodeContextMenu.target && <CanvasNodeContextMenu target={nodeContextMenu.target} onClose={nodeContextMenu.close} />}
          <CanvasInsertMenu screenToFlow={screenToFlow} />
          {connectingType && (
            <div className="fixed pointer-events-none text-xs bg-muted text-foreground rounded-lg" style={{left: mouse.x + 12, top: mouse.y + 12, padding: '4px 8px'}}>{connectingTypeName && `连接类型：${connectingTypeName}，`}拖到兼容加号或素材</div>
          )}
          {dialogs}
        </div>
      </OrthEdgeObstaclesContext.Provider>
    </CanvasRenderContext.Provider>
  )
}

// 为画布主体提供 React Flow 上下文。
export default function Canvas({ className }: CanvasInnerProps) {
  return (
    <ReactFlowProvider>
      <CanvasInner className={className} />
    </ReactFlowProvider>
  )
}
