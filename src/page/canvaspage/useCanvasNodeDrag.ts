// 管理节点拖动、对齐参考线、组内端口边界和 React Flow 位置变更。
import { useCallback, useRef, useState } from 'react'
import type { Node as FlowNode, NodeChange, OnNodeDrag } from '@xyflow/react'
import { buildAlignmentIndex, resolveNodeAlignment, type CanvasGuides, type AlignmentIndex } from './canvasAlignmentGuides'
import { useRFStore } from '@/stores/canvasStore'
import { resourceManager } from '@/lib/resources'

// 读取内部拖动元数据或样式对象，用于约束组内端口位置。
const readObjectRecord = (value: unknown): Record<string, unknown> | null => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

// 集中处理拖动生命周期，保留选区对齐、位置提交与历史边界。
export function useCanvasNodeDrag() {
  const onNodesChange = useRFStore((s) => s.onNodesChange)
  const [guides, setGuides] = useState<CanvasGuides | null>(null)
  const lastGuidesRef = useRef<CanvasGuides | null>(null)
  const [dragging, setDragging] = useState(false)

  type DragTrackingState = {
    index: AlignmentIndex
    excludeIds: Set<string>
  }
  type IoDragBounds = {
    groupId: string
    maxX: number
    maxY: number
    positionKey: 'ioInPos' | 'ioOutPos'
  }
  type PendingIoDragPosition = {
    groupId: string
    positionKey: 'ioInPos' | 'ioOutPos'
    rel: { x: number; y: number }
  }

  const dragTrackingRef = useRef<DragTrackingState | null>(null)
  const ioDragBoundsRef = useRef<IoDragBounds | null>(null)
  const pendingIoDragPositionRef = useRef<PendingIoDragPosition | null>(null)

  // 对齐参考排除整批选中节点，无选区时只排除当前拖动节点。
  const buildExcludeIdsForDragStart = (dragNodeId?: string | null) => {
    const ids = new Set<string>()
    for (const node of useRFStore.getState().nodes) {
      if (node.selected) ids.add(node.id)
    }
    if (!ids.size && dragNodeId) ids.add(dragNodeId)
    return ids
  }

  // 优先读取实测的组外框，缺失时采用原有拖动边界。
  const readNodeDimension = (value: unknown, fallback: number): number => {
    const numeric = Number(value)
    return Number.isFinite(numeric) && numeric > 0 ? numeric : fallback
  }

  // 将端口限制在组内。
  const clampPosition = (value: number, min: number, max: number): number =>
    Math.max(min, Math.min(max, value))

  // 对齐索引已包含整图节点快照，按本次排除集合读取拖动成员，无需再扫描和复制一份节点表。
  const setDragSnapIndex = (excludeIds: Set<string>) => {
    const index = buildAlignmentIndex(useRFStore.getState().nodes, excludeIds)
    dragTrackingRef.current = { index, excludeIds }
    return dragTrackingRef.current
  }

  // 冻结本轮拖动的参考坐标；组内输入输出节点另存拖动范围。
  const onNodeDragStart = useCallback<OnNodeDrag<FlowNode>>((_evt, node) => {
    setDragging(true)
    resourceManager.setNodeDragging(true)
    pendingIoDragPositionRef.current = null
    ioDragBoundsRef.current = null
    const id = typeof node?.id === 'string' ? node.id : null
    const excludeIds = buildExcludeIdsForDragStart(id)
    const { index } = setDragSnapIndex(excludeIds)
    const parentId = typeof node?.parentId === 'string' ? node.parentId : null
    if (node?.type === 'ioNode' && parentId) {
      const groupNode = index.nodesById.get(parentId)
      if (groupNode) {
        const styleRecord = readObjectRecord(groupNode.style)
        const groupWidth = readNodeDimension(groupNode.width, readNodeDimension(styleRecord?.width, 240))
        const groupHeight = readNodeDimension(groupNode.height, readNodeDimension(styleRecord?.height, 160))
        const nodeData = readObjectRecord(node?.data)
        ioDragBoundsRef.current = {
          groupId: parentId,
          maxX: Math.max(0, groupWidth - 96),
          maxY: Math.max(0, groupHeight - 28),
          positionKey: nodeData?.kind === 'io-in' ? 'ioInPos' : 'ioOutPos',
        }
      }
    }
  }, [])

  // 以与位置写入相同的吸附结果展示六类校准线，并暂存组内 IO 节点位置。
  const onNodeDrag = useCallback<OnNodeDrag<FlowNode>>((_evt, node) => {
    // 参考坐标在拖动开始时冻结，逐帧通过二分查找匹配，避免扫描全部节点。
    const { index, excludeIds } = dragTrackingRef.current ?? setDragSnapIndex(new Set(node.id ? [node.id] : []))
    const dragNode = excludeIds.has(node.id) ? index.nodesById.get(node.id) ?? node : node
    const { guides: next } = resolveNodeAlignment({ ...dragNode, position: node.position }, index)

    const prev = lastGuidesRef.current
    if (prev?.vx !== next.vx || prev?.hy !== next.hy || prev?.cx !== next.cx || prev?.cy !== next.cy || prev?.rx !== next.rx || prev?.by !== next.by) {
      lastGuidesRef.current = next
      setGuides(next)
    }

    // 组内端口的相对坐标只在松手时写入一次，避免逐帧更新整个组。
    const ioBounds = ioDragBoundsRef.current
    if (node?.type === 'ioNode' && ioBounds) {
      const positionX = Number(node?.position?.x)
      const positionY = Number(node?.position?.y)
      if (Number.isFinite(positionX) && Number.isFinite(positionY)) {
        pendingIoDragPositionRef.current = {
          groupId: ioBounds.groupId,
          positionKey: ioBounds.positionKey,
          rel: {
            x: clampPosition(positionX, 0, ioBounds.maxX),
            y: clampPosition(positionY, 0, ioBounds.maxY),
          },
        }
      }
    }
  }, [])

  // 松手后释放吸附状态，并提交组内端口的最终相对坐标。
  const onNodeDragStop: OnNodeDrag = useCallback((_event, _node) => {
    const pendingIoDragPosition = pendingIoDragPositionRef.current
    lastGuidesRef.current = null
    setGuides(null)
    setDragging(false)
    resourceManager.setNodeDragging(false)
    dragTrackingRef.current = null
    ioDragBoundsRef.current = null
    pendingIoDragPositionRef.current = null
    if (pendingIoDragPosition) {
      useRFStore.setState((s) => ({
        nodes: s.nodes.map((n) =>
          n.id === pendingIoDragPosition.groupId
            ? { ...n, data: { ...n.data, [pendingIoDragPosition.positionKey]: pendingIoDragPosition.rel } }
            : n,
        ),
      }))
    }
  }, [])

  // 归一化拖动变更并应用六类对齐吸附，保留组约束、拖动历史边界与位置去重。
  const handleNodesChange = useCallback((changes: NodeChange<FlowNode>[]) => {
    // React Flow 拖动时可能产生临时删除事件，节点删除只允许走显式操作。
    const normalizedChanges: NodeChange<FlowNode>[] = []
    const movedIds = new Set<string>()
    let hasPosition = false
    let draggingTick = false
    for (const change of changes || []) {
      if (change.type === 'remove') continue
      if (change.type !== 'position' || !change.position) {
        normalizedChanges.push(change)
        continue
      }
      hasPosition = true
      if (typeof change.id === 'string' && change.id) movedIds.add(change.id)
      // 拖动期间补全移动标记，保留明确的开始、结束事件和原始批次顺序。
      const positionChange = dragging && typeof change.dragging !== 'boolean' ? { ...change, dragging: true } : change
      if (positionChange.dragging === true) draggingTick = true
      normalizedChanges.push(positionChange)
    }
    if (!normalizedChanges.length) return
    if (!hasPosition) {
      onNodesChange(normalizedChanges)
      return
    }

    // 连续拖动只吸附本轮冻结的成员。松手和程序定位使用最新快照，同一份索引也用于位置去重。
    const tracking = draggingTick ? dragTrackingRef.current ?? setDragSnapIndex(movedIds) : null
    const index = tracking?.index ?? buildAlignmentIndex(useRFStore.getState().nodes, movedIds)
    const compacted: NodeChange<FlowNode>[] = []
    for (const change of normalizedChanges) {
      if (change.type !== 'position' || !change.position || (tracking && !tracking.excludeIds.has(change.id))) {
        compacted.push(change)
        continue
      }
      const node = index.nodesById.get(change.id)
      if (!node) {
        compacted.push(change)
        continue
      }
      const { position } = resolveNodeAlignment({ ...node, position: change.position }, index)
      // 即使坐标未变，也要保留拖动开始和结束标记。只去掉非拖动批次的重复定位。
      if (!draggingTick && typeof change.dragging !== 'boolean') {
        const dx = Math.abs(Number(node.position?.x) - Number(position.x))
        const dy = Math.abs(Number(node.position?.y) - Number(position.y))
        if (dx <= 0.001 && dy <= 0.001) continue
      }
      compacted.push({ ...change, position })
    }
    if (compacted.length) onNodesChange(compacted)
  }, [dragging, onNodesChange])

  return { dragging, guides, onNodeDragStart, onNodeDrag, onNodeDragStop, handleNodesChange }
}
