// 校验资产服务候选卡片并投影到当前 React Flow 画布，保留节点身份、组关系和原始媒体字段。
import { layoutCanvasBatch, CANVAS_GRID_GAP, CANVAS_RELATION_GAP, inheritCanvasParent, adjacentCanvasPosition } from '../canvasPlacement'
import { canvasCenter } from '../canvasViewport'
import { captureCanvasInteraction } from '../canvasNodeFocus'
import { selectedCanvasResult } from '../canvasContent'
import type { Connection, Node } from '@xyflow/react'
import { convertCanvasResources } from '@/api/canvasResources'
import { graphNodeToRuntimeData, validateCanvasNodes, type GraphNode } from '../graphDocument'
import { estimateNodeRenderSize } from '../nodeSizes'
import { useRFStore } from '@/stores/canvasStore'
import { useUIStore } from '@/stores/uiStore'
import { useCanvasModelCatalogStore } from '@/stores/canvasModelCatalogStore'
import { isCanvasConnectionAllowed } from '../canvasConfigRuntime'
import { getStaticTaskHandles } from '../nodes/taskNodeHelpers'
import { getTaskNodeSchema } from '../nodes/taskNodeSchema'
import { getNodeAbsPosition } from '../utils/nodeBounds'

// 直接消费完整节点，仅保留结果身份与选中结果关联保护，不检查字段类型或必填项。
function readResourceNode(value: unknown): GraphNode {
  const item = value as GraphNode
  if (item.kind === 'entity') return item
  const ids = item.content.results.map(result => result.id)
  if (new Set(ids).size !== ids.length || item.content.results.some(result => result.media_type !== item.kind)) throw new Error('素材结果 ID 重复或类型不匹配')
  if (item.content.selected_result_id && !selectedCanvasResult(item)) throw new Error('素材主结果 ID 无效')
  return item
}

// 校验并投影完整节点，根卡先保留局部原点，供调用方确定素材顺序与排版方式。
export function projectUnplacedCanvasResourceNodes(values: readonly unknown[], existing: readonly Node[]): Node[] {
  if (!values.length) throw new Error('转换接口没有返回画布节点')
  const raw = values.map(readResourceNode)
  const ids = new Set(raw.map(node => node.id))
  if (ids.size !== raw.length || existing.some(node => ids.has(node.id))) throw new Error('画布节点 ID 重复，无法添加')
  const groups = raw.filter(node => node.node_type === 'group')
  const children = new Map(groups.map(group => [group.id, [] as GraphNode[]]))
  for (const node of raw) {
    if (!node.group_id) continue
    const siblings = children.get(node.group_id)
    if (!siblings) throw new Error('画布组关系无效')
    siblings.push(node)
  }
  const errors = validateCanvasNodes(raw)
  if (errors.length) throw new Error(`转换节点无效：${errors[0]}`)

  // 缺少组内横坐标时，按响应中的同组顺序计算。混有 Entity 的组沿用较宽的步长。
  const childX = new Map<string, number>()
  for (const siblings of children.values()) {
    const step = siblings.some(node => node.kind === 'entity')
      ? estimateNodeRenderSize({ kind: 'entity' }).w + CANVAS_GRID_GAP : 340
    siblings.forEach((node, index) => childX.set(node.id, 16 + index * step))
  }

  // 只计算显示坐标和外框，不覆盖 graphNode 中的服务端原始值。
  return [...groups, ...raw.filter(node => node.node_type !== 'group')].map(item => {
    const data = graphNodeToRuntimeData(item)
    const size = estimateNodeRenderSize({ kind: item.kind, data })
    const isMedia = item.kind === 'image' || item.kind === 'video'
    const position = item.group_id
      ? { x: typeof item.position.x === 'number' ? item.position.x : childX.get(item.id)!,
        y: typeof item.position.y === 'number' ? item.position.y : 40 }
      : { x: 0, y: 0 }
    return {
      id: item.id, type: item.node_type === 'group' ? 'groupNode' : 'taskNode', position,
      ...(item.group_id ? { parentId: item.group_id } : null),
      // 媒体外框随处理中／完成态测量；Entity 保持自动高度，原始尺寸留在 data 中用于保存。
      style: { width: isMedia ? undefined : item.kind === 'entity' ? size.w : typeof item.size.width === 'number' ? item.size.width : size.w,
        height: isMedia || item.kind === 'entity' ? undefined : typeof item.size.height === 'number' ? item.size.height : size.h },
      data,
    }
  })
}

// 保留通用投影入口的默认排版，指定锚点从左上角开始，否则整批居中。
export function projectCanvasResourceNodes(values: readonly unknown[], existing: readonly Node[], anchor?: { x: number; y: number }): Node[] {
  const nodes = projectUnplacedCanvasResourceNodes(values, existing)
  return layoutCanvasBatch(nodes, anchor ?? canvasCenter({ w: 0, h: 0 }), { align: anchor ? 'start' : 'center' })
}

// 普通档案保留按素材 ID 排序；Entity 直接按响应顺序消费，不匹配或去重主体业务 ID。
export function orderConvertedResources(nodes: Node[], assetIds: readonly string[]): Node[] {
  const requested = new Set(assetIds)
  const matched = new Map<string, Node>()
  for (const node of nodes.filter(node => node.data.kind !== 'entity')) {
    const id = selectedCanvasResult(node.data)?.asset_id
    if (typeof id !== 'string' || !requested.has(id)) throw new Error('转换响应包含无法匹配的素材')
    if (matched.has(id)) throw new Error('转换响应重复返回同一素材')
    matched.set(id, node)
  }
  if (matched.size !== assetIds.length) throw new Error('转换响应未包含全部素材选择项')
  return [...assetIds.map(id => matched.get(id)!), ...nodes.filter(node => node.data.kind === 'entity')]
}

// 转换前冻结锚点，关联结果按来源双列追加；每次 Entity 转换使用服务端新节点，不复用已有主体。
export async function convertAndAddCanvasResources(
  input: { assetIds?: string[]; entityIds?: string[] },
  beforeInsert?: (nodes: Node[]) => Connection[] | void,
  sourceNodeId?: string,
): Promise<Node[]> {
  const ui = useUIStore.getState()
  const flowId = ui.currentFlow.id
  if (!flowId || ui.viewOnly) throw new Error('当前画布不可编辑')
  // 同次选择共用一次请求，异步回写仍绑定原画布。
  if (!input.assetIds?.length && !input.entityIds?.length) throw new Error('请选择要添加的素材或 Entity')
  const anchor = sourceNodeId ? adjacentCanvasPosition(useRFStore.getState().nodes, sourceNodeId) : canvasCenter({ w: 0, h: 0 })
  const interactionVersion = captureCanvasInteraction()
  const values = await convertCanvasResources({ assetIds: input.assetIds ?? [], entityIds: input.entityIds ?? [] })
  const current = useUIStore.getState()
  if (current.currentFlow.id !== flowId || current.currentProject?.id !== ui.currentProject?.id || current.viewOnly) throw new Error('画布已切换或不可编辑，已取消添加')
  const store = useRFStore.getState()
  if (sourceNodeId && !store.nodes.some(node => node.id === sourceNodeId)) throw new Error('来源节点已删除')
  const ordered = orderConvertedResources(projectUnplacedCanvasResourceNodes(values, store.nodes), input.assetIds ?? [])
  // Entity 使用返回节点顺序；不从顺序推断它与主体业务 ID 的对应关系。
  let nodes = layoutCanvasBatch(ordered, anchor, { align: sourceNodeId ? 'start' : 'center' })
  if (sourceNodeId) nodes = inheritCanvasParent(store.nodes, sourceNodeId, nodes)
  const connections = beforeInsert?.(nodes)
  store.appendImportedNodes(nodes, connections ?? [], { interactionVersion,
    placement: sourceNodeId ? { sourceIds: [sourceNodeId], anchor } : { mode: 'auto' } })
  useUIStore.getState().setDirty(true)
  return nodes
}

// 转换后复核画布和连线规则，参考节点从目标左侧按选择顺序向外双列续排。
export async function connectCanvasEntitiesToNode(entityIds: string[], targetNodeId: string): Promise<void> {
  const ui = useUIStore.getState()
  const projectId = ui.currentProject?.id
  const flowId = ui.currentFlow.id
  const config = useCanvasModelCatalogStore.getState().config
  const initial = useRFStore.getState()
  const target = initial.nodes.find(node => node.id === targetNodeId)
  if (!flowId || ui.viewOnly || !target || typeof target.data.kind !== 'string') throw new Error('当前节点已不可编辑')
  if (!config || !isCanvasConnectionAllowed('entity', target.data.kind, config)) throw new Error('当前节点不支持 Entity 连线')
  const frozenPosition = getNodeAbsPosition(target, new Map(initial.nodes.map(node => [node.id, node])))
  const interactionVersion = captureCanvasInteraction()
  const values = await convertCanvasResources({ assetIds: [], entityIds })

  const current = useUIStore.getState()
  const state = useRFStore.getState()
  const currentTarget = state.nodes.find(node => node.id === targetNodeId)
  const currentConfig = useCanvasModelCatalogStore.getState().config
  if (current.currentProject?.id !== projectId || current.currentFlow.id !== flowId || current.viewOnly || !currentTarget
    || typeof currentTarget.data.kind !== 'string') throw new Error('画布已切换或当前节点已删除，已取消添加')
  if (!currentConfig || !isCanvasConnectionAllowed('entity', currentTarget.data.kind, currentConfig)) throw new Error('当前节点不支持 Entity 连线')
  const converted = projectUnplacedCanvasResourceNodes(values, state.nodes)
  const anchor = { x: frozenPosition.x - CANVAS_RELATION_GAP, y: frozenPosition.y }
  const targetHandles = getStaticTaskHandles(getTaskNodeSchema(currentTarget.data.kind).handles).targets
  const targetHandle = (targetHandles.find(handle => handle.type === 'entity')
    ?? targetHandles.find(handle => handle.type === 'any') ?? targetHandles[0])?.id
  const sourceHandle = getStaticTaskHandles(getTaskNodeSchema('entity').handles).sources[0]?.id
  if (!sourceHandle || !targetHandle) throw new Error('当前节点缺少 Entity 连线句柄')
  const connections: Connection[] = converted.map(source => ({ source: source.id, target: targetNodeId, sourceHandle, targetHandle }))
  state.appendImportedNodes(inheritCanvasParent(state.nodes, targetNodeId, converted), connections, { placement: { side: 'left', targetId: targetNodeId, anchor }, interactionVersion })
  if (converted.length || connections.length) useUIStore.getState().setDirty(true)
}

// 单任务只接收一个包含全部结果的完整节点；已有任务必须保持服务端身份，不拼接其他资产节点。
export async function convertTaskNode(kind: 'image' | 'video', ids: readonly (string | null | undefined)[], targetId?: string): Promise<GraphNode> {
  if (!ids.length || ids.some(id => typeof id !== 'string' || !id.trim())) throw new Error('生成结果缺少素材 ID，无法转换到画布')
  const assetIds = [...new Set(ids as string[])]
  const raw = await convertCanvasResources({ assetIds, entityIds: [] })
  if (raw.length !== 1) throw new Error('生成回写需要一个包含全部结果的完整任务 node，前端不合并多个转换节点')
  const node = readResourceNode(raw[0])
  if (node.node_type !== 'task' || node.kind !== kind) throw new Error('生成结果类型与目标节点不符')
  if (targetId !== undefined && node.id !== targetId) throw new Error('生成回写缺少原任务的完整 node：转换节点 ID 与目标不一致')
  if (assetIds.some(id => !node.content.results.some(result => result.asset_id === id))) throw new Error('完整任务 node 未包含全部生成素材')
  return node
}
