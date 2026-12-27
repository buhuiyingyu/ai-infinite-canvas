// 管理拖线、端口命中预览、Alt 快捷连线和连接合法性判断。
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import {
  useReactFlow, type Connection, type ConnectionLineComponentProps, type Edge as FlowEdge, type Node as FlowNode,
  type NodeMouseHandler, type OnConnectStart, type OnConnectEnd,
} from '@xyflow/react'
import { wouldCreateCanvasCycle } from './canvasConnections'
import { isCanvasConnectionAllowed } from './canvasConfigRuntime'
import { getNodeDataString, pickDefaultSourceHandle, pickDefaultTargetHandle } from './canvasConnectionHandles'
import { MagneticConnectionPreview } from './edges/MagneticConnectionPreview'
import { dashedConnectionStyle } from './edges/edgeStyle'
import { useRFStore } from '@/stores/canvasStore'
import { useUIStore } from '@/stores/uiStore'
import { useInsertMenuStore } from '@/stores/insertMenuStore'
import { getHandleTypeLabel } from './utils/handleLabels'
import { useCanvasModelCatalogStore } from '@/stores/canvasModelCatalogStore'
import { getConnectionDropHandles } from './utils/connectionDropTarget'

type RoutedConnection = Connection & {
  type?: FlowEdge['type']
}

// 鼠标或触屏结束时取真实松手坐标。
function readPointerClientPoint(evt: MouseEvent | TouchEvent): { x: number; y: number } | null {
  if ('clientX' in evt && typeof evt.clientX === 'number' && typeof evt.clientY === 'number') {
    return { x: evt.clientX, y: evt.clientY }
  }
  if ('changedTouches' in evt && evt.changedTouches.length > 0) {
    const touch = evt.changedTouches[0]
    return { x: touch.clientX, y: touch.clientY }
  }
  return null
}

// 管理当前画布的连线交互与拖线预览，点击空白、外部拖入和切换只读均可取消。
export function useCanvasConnections(rootRef: RefObject<HTMLDivElement | null>, nodes: FlowNode[], edges: FlowEdge[]) {
  const rf = useReactFlow()
  const canvasConfig = useCanvasModelCatalogStore(state => state.config)
  const onConnect = useRFStore((s) => s.onConnect)
  const viewOnly = useUIStore(s => s.viewOnly)
  const edgeRoute = useUIStore(s => s.edgeRoute)
  const [isConnecting, setIsConnecting] = useState(false)
  const [connectingType, setConnectingType] = useState<string | null>(null)
  const connectingTypeName = getHandleTypeLabel(connectingType, canvasConfig)
  const connectFromRef = useRef<{ nodeId: string; handleId: string | null; handleType: 'source' | 'target' } | null>(null)
  const [pendingSource, setPendingSource] = useState<string | null>(null)
  const [mouse, setMouse] = useState({ x: 0, y: 0 })

  // 拖线、端口提示和 Alt 快捷连接共用预检。优先排除无效组合和重复边，再遍历下游检查环路。
  const getAllowedKinds = useCallback((source: string, target: string) => {
    if (viewOnly || !source || !target || source === target) return null
    const config = useCanvasModelCatalogStore.getState().config
    if (!config) return null
    const sourceKind = getNodeDataString(nodes.find(node => node.id === source), 'kind')
    const targetKind = getNodeDataString(nodes.find(node => node.id === target), 'kind')
    if (!isCanvasConnectionAllowed(sourceKind, targetKind, config)) return null
    if (edges.some(edge => edge.source === source && edge.target === target)) return null
    if (wouldCreateCanvasCycle(nodes, edges, source, target)) return null
    return { sourceKind, targetKind }
  }, [nodes, edges, viewOnly])

  // React Flow 只需要预检结果，实际提交仍由 Store 按最新图复核。
  const isValidConnection = useCallback(({ source, target }: Pick<Connection, 'source' | 'target'>) =>
    getAllowedKinds(source, target) !== null, [getAllowedKinds])

  type SnapTarget = {
    el: HTMLElement
    connection: Connection
    flow: { x: number; y: number }
  }

  const snapHandleElRef = useRef<HTMLElement | null>(null)
  const [snapTarget, setSnapTarget] = useState<SnapTarget | null>(null)

  // 清除本次命中的端口高亮和预览，避免离开卡片后保留旧目标。
  const clearSnapTarget = useCallback(() => {
    const prev = snapHandleElRef.current
    if (prev) prev.classList.remove('tc-handle--snap')
    snapHandleElRef.current = null
    setSnapTarget(null)
  }, [])

  // 预览与松手共用实际命中判定；反向拖线仍按来源到目标的方向校验和提交。
  const resolveDropTarget = useCallback((point: { x: number; y: number }): SnapTarget | null => {
    const from = connectFromRef.current
    if (!from || viewOnly) return null
    const direction = from.handleType === 'source' ? 'target' : 'source'
    for (const el of getConnectionDropHandles(rootRef.current, point, direction, connectingType)) {
      const nodeId = el.closest('.react-flow__node')?.getAttribute('data-id')
      const handleId = el.getAttribute('data-handleid')
      if (!nodeId || !handleId) continue
      const connection: Connection = from.handleType === 'source'
        ? { source: from.nodeId, sourceHandle: from.handleId, target: nodeId, targetHandle: handleId }
        : { source: nodeId, sourceHandle: handleId, target: from.nodeId, targetHandle: from.handleId }
      if (!isValidConnection(connection)) continue
      const rect = el.getBoundingClientRect()
      return { el, connection, flow: rf.screenToFlowPosition({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }, { snapToGrid: false }) }
    }
    return null
  }, [connectingType, isValidConnection, rf, rootRef, viewOnly])

  // 拖线确认与 Alt 快捷连接共用提交入口，保留当前走线样式。
  const handleConnect = useCallback((c: Connection) => {
    const routedConnection: RoutedConnection = {
      ...c,
      type: edgeRoute === 'orth' ? 'orth' : 'typed',
    }
    onConnect(routedConnection)
  }, [edgeRoute, onConnect])

  // 记录拖线起点和方向；松手时重新命中目标，不采用 React Flow 缓存的上次移动结果。
  const onConnectStart = useCallback<OnConnectStart>((evt, params) => {
    clearSnapTarget()
    const point = readPointerClientPoint(evt)
    if (point) setMouse(point)
    setPendingSource(null)
    setIsConnecting(true)
    const h = params.handleId || ''
    const inferredHandleType = params.handleType ?? (
      h.startsWith('out-') ? 'source'
      : h.startsWith('in-') ? 'target'
      : undefined
    )
    if (inferredHandleType === 'source' && h.startsWith('out-')) {
      setConnectingType(h.slice(4))
    } else if (inferredHandleType === 'target' && h.startsWith('in-')) {
      setConnectingType(h.slice(3))
    } else {
      setConnectingType(null)
    }

    // 两种方向都精确命中，拖到空白处分别创建下游或上游。
    if (inferredHandleType && params.nodeId) {
      connectFromRef.current = { nodeId: params.nodeId, handleId: params.handleId || null, handleType: inferredHandleType }
    } else {
      connectFromRef.current = null
    }
  }, [clearSnapTarget])

  // 松手连接实际命中的端口；空白处固定落点，输入端支持反向新增上游。
  const onConnectEnd = useCallback<OnConnectEnd>((evt) => {
    const from = connectFromRef.current
    const release = readPointerClientPoint(evt)
    if (from && release && !viewOnly) {
      const target = resolveDropTarget(release)
      if (target) {
        handleConnect(target.connection)
      } else {
        // 菜单位置和画布落点分开保存，视口变化或菜单贴边不改变松手位置。
        useInsertMenuStore.getState().openMenu({
          x: release.x,
          y: release.y,
          flowPosition: rf.screenToFlowPosition(release, { snapToGrid: false }),
          fromNodeId: from.nodeId,
          fromHandle: from.handleId || (from.handleType === 'source' ? 'out-any' : 'in-any'),
        })
      }
    }
    setConnectingType(null)
    setIsConnecting(false)
    connectFromRef.current = null
    clearSnapTarget()
  }, [clearSnapTarget, handleConnect, resolveDropTarget, rf, viewOnly])

  // 点击空白或结束快捷连线时清除来源和类型提示，节点选择由 React Flow 处理。
  const clearPendingSource = useCallback(() => {
    setPendingSource(null)
    setConnectingType(null)
  }, [])

  useEffect(() => {
    // 拖线期间起点可能被撤销或删除。
    const hasNode = (id?: string | null) => !!id && nodes.some(n => n.id === id)
    if (pendingSource && !hasNode(pendingSource)) {
      clearPendingSource()
    }
    if (connectFromRef.current && !hasNode(connectFromRef.current.nodeId)) {
      connectFromRef.current = null
      setConnectingType(null)
      setIsConnecting(false)
      clearSnapTarget()
    }
  }, [clearPendingSource, clearSnapTarget, nodes, pendingSource])

  // 指针命中卡片或加号才显示连接预览，离开后立即清除，松手不依赖这份预览状态。
  useEffect(() => {
    if (!isConnecting) {
      clearSnapTarget()
      return
    }
    if (!connectFromRef.current) return

    const raf = window.requestAnimationFrame(() => {
      const best = resolveDropTarget({ x: mouse.x, y: mouse.y })
      if (!best) {
        clearSnapTarget()
        return
      }

      setSnapTarget(best)

      const prev = snapHandleElRef.current
      if (prev && prev !== best.el) prev.classList.remove('tc-handle--snap')
      best.el.classList.add('tc-handle--snap')
      snapHandleElRef.current = best.el
    })

    return () => {
      window.cancelAnimationFrame(raf)
    }
  }, [clearSnapTarget, resolveDropTarget, isConnecting, mouse.x, mouse.y])

  // 将原有候选端口交给独立预览组件；边缘坐标仅用于绘制，不参与命中和提交。
  const MagneticConnectionLine = useCallback((props: ConnectionLineComponentProps) => {
    return <MagneticConnectionPreview {...props} snapTarget={snapTarget} />
  }, [snapTarget])

  // Alt 首次点击记录来源，第二次点击后总是清除待连线状态。无效组合与重复点击保持静默。
  const onNodeClick = useCallback<NodeMouseHandler<FlowNode>>((event, node) => {
    if (viewOnly || !node.id) return
    if (pendingSource) {
      clearPendingSource()
      if (!event.altKey) return
      const kinds = getAllowedKinds(pendingSource, node.id)
      if (!kinds) return
      const sourceHandle = pickDefaultSourceHandle(kinds.sourceKind)
      const targetHandle = pickDefaultTargetHandle(kinds.targetKind, kinds.sourceKind)
      if (sourceHandle && targetHandle) {
        handleConnect({ source: pendingSource, sourceHandle, target: node.id, targetHandle })
      }
      return
    }
    if (!event.altKey) return
    const kind = getNodeDataString(node, 'kind')
    if (!kind || !canvasConfig?.connection_rules.some(rule => rule.source === kind && rule.allowed)) return
    setPendingSource(node.id)
    setConnectingType(kind)
  }, [viewOnly, pendingSource, clearPendingSource, getAllowedKinds, handleConnect, canvasConfig])

  // 外部拖放会打断连线，不能让随后的松手提交旧起点。
  const cancelConnection = useCallback(() => {
    setIsConnecting(false)
    clearPendingSource()
    connectFromRef.current = null
  }, [clearPendingSource])

  const closeInsertMenu = useInsertMenuStore(s => s.closeMenu)
  // 手动只读保留视角，取消未完成的连线和新增菜单。
  useEffect(() => {
    if (!viewOnly) return
    closeInsertMenu()
    cancelConnection()
    clearSnapTarget()
  }, [viewOnly, closeInsertMenu, cancelConnection, clearSnapTarget])

  return {
    isConnecting, connectingType, connectingTypeName, pendingSource, mouse, setMouse,
    clearSnapTarget, cancelConnection, onConnectStart, onConnectEnd, onPaneClick: clearPendingSource, onNodeClick, isValidConnection,
    MagneticConnectionLine, connectionLineStyle: dashedConnectionStyle,
  }
}
