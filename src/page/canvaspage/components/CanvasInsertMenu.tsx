// 空白处或拖线松手后的插入菜单，按配置创建节点并接入已有画布关系。
import { useEffect, useMemo, useRef } from 'react'
import type { Edge as FlowEdge, XYPosition } from '@xyflow/react'
import { requestCanvasNodeFocus } from '../canvasNodeFocus'
import { appendCanvasConnection, syncCanvasNodeConnections } from '../canvasConnections'
import { genTaskNodeId } from '../nodes/taskNodeHelpers'
import { getTaskNodeSchema } from '../nodes/taskNodeSchema'
import { getNodeDataString, pickDefaultSourceHandle, pickDefaultTargetHandle } from '../canvasConnectionHandles'
import NodeCreationMenu, { NODE_CREATION_PANEL_CLASS_NAME, type NodeCreationOption } from '../panels/NodeCreationMenu'
import { useRFStore } from '@/stores/canvasStore'
import { toast } from '@/components/toast'
import { useUIStore } from '@/stores/uiStore'
import { useInsertMenuStore } from '@/stores/insertMenuStore'
import { useInsertMenuState } from '@/storeHooks/useInsertMenuState'
import { getHandleTypeLabel } from '../utils/handleLabels'
import { useCanvasModelCatalogStore } from '@/stores/canvasModelCatalogStore'
import { isCanvasConnectionAllowed, buildTaskNodeDefaults, listVisibleCanvasNodeTypes } from '../canvasConfigRuntime'
import { placeNewCanvasNodes, positionAtCanvasHandle } from '../canvasPlacement'
import { PanelCard } from '@/components/PanelCard'

// 插入菜单在固定落点创建节点，仅拖线入口按方向筛选类型。
export default function CanvasInsertMenu({ screenToFlow }: { screenToFlow: (point: XYPosition) => XYPosition }) {
  const nodes = useRFStore((s) => s.nodes)
  const canvasConfig = useCanvasModelCatalogStore(state => state.config)
  const canvasConfigStatus = useCanvasModelCatalogStore(state => state.status)
  const canvasConfigError = useCanvasModelCatalogStore(state => state.error)
  const edgeRoute = useUIStore(s => s.edgeRoute)
  const insertMenu = useInsertMenuState()
  const closeInsertMenu = useInsertMenuStore(s => s.closeMenu)
  const insertMenuRef = useRef<HTMLDivElement | null>(null)

  // 按端口方向提取媒体类型，仅用于菜单文案。
  const parseHandleTypeFromId = (handleId?: string | null): string => {
    const raw = String(handleId || '')
    if (raw.startsWith('out-')) return raw.slice(4).split('-')[0] || 'any'
    if (raw.startsWith('in-')) return raw.slice(3).split('-')[0] || 'any'
    return 'any'
  }

  // 按固定落点及拖线方向创建并连接节点；提交后统一拉近，不改变端口对齐坐标。
  const handleInsertNodeAt = (
    targetKind: string,
    menuState: { x: number; y: number; flowPosition?: { x: number; y: number }; fromNodeId?: string; fromHandle?: string | null; targetHandleId?: string | null },
  ) => {
    if (!canvasConfig) return
    const posFlow = menuState.flowPosition ?? screenToFlow({ x: menuState.x, y: menuState.y })
    const upstreamNode = menuState.fromNodeId
      ? useRFStore.getState().nodes.find(n => n.id === menuState.fromNodeId)
      : undefined
    const sourceKind = getNodeDataString(upstreamNode, 'kind')
    const reverse = menuState.fromHandle?.startsWith('in-') === true
    let createdNodeId: string | undefined

    useRFStore.setState(s => {
      const id = genTaskNodeId()
      const schema = getTaskNodeSchema(targetKind)
      const label = schema.label || schema.kind || 'Node'
      const catalog = useCanvasModelCatalogStore.getState()
      if (!catalog.config || !catalog.templates || !catalog.response) return s
      const bundle = { config: catalog.config, templates: catalog.templates, models: catalog.response.data.models }
      const defaults = buildTaskNodeDefaults(schema.kind, bundle)
      const data: Record<string, unknown> = { ...defaults, label, kind: schema.kind }

      const handleId = reverse ? pickDefaultSourceHandle(schema.kind) : menuState.targetHandleId || pickDefaultTargetHandle(schema.kind, sourceKind)
      const node = { id, type: 'taskNode' as const, position: menuState.fromNodeId ? positionAtCanvasHandle(schema.kind, handleId, posFlow) : posFlow, data, selected: true }
      // 让新节点排在末尾并接管单选，旧节点的显示顺序由画布独立保留。
      const nodes = [...s.nodes.map(existing => existing.selected ? { ...existing, selected: false } : existing), ...placeNewCanvasNodes(s.nodes, [node], { mode: 'exact' })]

      let edgesNext = s.edges.map(edge => edge.selected ? { ...edge, selected: false } : edge)
      if (menuState.fromNodeId) {
        const fromHandle = menuState.fromHandle || pickDefaultSourceHandle(sourceKind)
        const edgeId = `e-${menuState.fromNodeId}-${id}-${Date.now().toString(36)}`
        const edge: FlowEdge = {
          id: edgeId,
          source: reverse ? id : menuState.fromNodeId,
          target: reverse ? menuState.fromNodeId : id,
          sourceHandle: reverse ? handleId : fromHandle,
          targetHandle: reverse ? fromHandle : handleId,
          type: edgeRoute === 'orth' ? 'orth' : 'typed',
          animated: false,
        }
        if (handleId && isCanvasConnectionAllowed(reverse ? schema.kind : sourceKind, reverse ? sourceKind : schema.kind, canvasConfig)) {
          edgesNext = appendCanvasConnection(nodes, edgesNext, edge)
        }
      }

      const connectedNodes = syncCanvasNodeConnections(nodes, edgesNext)
      createdNodeId = id
      return {
        nodes: connectedNodes, edges: edgesNext,
        historyPast: [...s.historyPast, structuredClone({ nodes: s.nodes, edges: s.edges })].slice(-50),
        historyFuture: [],
      }
    })

    closeInsertMenu()
    if (createdNodeId) requestCanvasNodeFocus([createdNodeId])
  }

  // 从同一配置快照取得可创建类型及其说明，保留连线入口的上下文标题。
  const insertMenuContent = useMemo(() => {
    if (!insertMenu.open) return null

    const fromNode = nodes.find((node) => node.id === insertMenu.fromNodeId)
    const fromData = fromNode?.data
    const fromRecord = fromData && typeof fromData === 'object' ? fromData as Record<string, unknown> : null
    const fromKind = typeof fromRecord?.kind === 'string' ? fromRecord.kind : undefined
    const fromLabel = typeof fromRecord?.label === 'string' ? fromRecord.label.trim() : ''
    const reverse = insertMenu.fromHandle?.startsWith('in-') === true
    const sourceType = parseHandleTypeFromId(insertMenu.fromHandle)
    const typeName = getHandleTypeLabel(sourceType, canvasConfig)
    const title = fromLabel
      ? reverse ? `为「${fromLabel}」添加输入` : `从「${fromLabel}」继续${typeName ? '（' + typeName + '）' : ''}`
      : '添加节点'

    // 普通空白菜单只看可创建类型；从输入端拉线时，新节点是来源，连线方向相反。
    const schemaCandidates: NodeCreationOption[] = canvasConfig
      ? listVisibleCanvasNodeTypes(canvasConfig).filter(item => {
        if (!insertMenu.fromNodeId) return true
        return reverse
          ? isCanvasConnectionAllowed(item.id, fromKind, canvasConfig)
          : isCanvasConnectionAllowed(fromKind, item.id, canvasConfig)
      }).map(item => {
        const schema = getTaskNodeSchema(item.id)
        return { schema, targetHandleId: reverse ? pickDefaultSourceHandle(schema.kind) : fromKind ? pickDefaultTargetHandle(schema.kind, fromKind) : null,
          label: item.name, description: item.description, icon: item.icon }
      }) : []

    return {
      title,
      schemaCandidates,
    }
  }, [
    insertMenu.fromHandle,
    insertMenu.fromNodeId,
    nodes,
    insertMenu.open,
    canvasConfig,
  ])

  useEffect(() => {
    if (!insertMenu.open) return
    // 点击菜单外部关闭；内部按钮需先完成当前选择。
    const onDown = (ev: MouseEvent) => {
      const target = ev.target as HTMLElement | null
      if (!target) return
      if (insertMenuRef.current && insertMenuRef.current.contains(target)) return
      closeInsertMenu()
    }
    window.addEventListener('mousedown', onDown, true)
    return () => window.removeEventListener('mousedown', onDown, true)
  }, [closeInsertMenu, insertMenu.open])

  if (!insertMenuContent) return null
  return (
    <PanelCard padding="compact" ref={insertMenuRef}
      className={`${NODE_CREATION_PANEL_CLASS_NAME} fixed z-60 w-62 max-w-[calc(100vw_-_24px)] max-h-[calc(100dvh_-_24px)] overflow-y-auto`}
      style={{
        left: Math.max(12, Math.min(insertMenu.x + 10, window.innerWidth - 260)),
        top: Math.max(12, Math.min(insertMenu.y + 10, window.innerHeight - (104 + insertMenuContent.schemaCandidates.length * 60))),
      }}>
      <NodeCreationMenu
        title={insertMenuContent.title}
        sectionLabel={insertMenu.fromNodeId ? '新建节点' : undefined}
        options={insertMenuContent.schemaCandidates}
        emptyMessage={!canvasConfig ? canvasConfigStatus === 'loading' ? '画布配置加载中' : canvasConfigError ?? '画布配置尚未就绪' : undefined}
        onSelect={({ schema, targetHandleId }) => {
          try {
            handleInsertNodeAt(schema.kind, {
              x: insertMenu.x,
              y: insertMenu.y,
              flowPosition: insertMenu.flowPosition,
              fromNodeId: insertMenu.fromNodeId,
              fromHandle: insertMenu.fromHandle,
              targetHandleId,
            })
          } catch (error) {
            // 模板由点击后的创建链读取；缺失时提示创建失败，不提前筛掉菜单项。
            toast(error instanceof Error ? error.message : '创建节点失败', 'warning')
          }
        }}
      />
    </PanelCard>
  )
}
