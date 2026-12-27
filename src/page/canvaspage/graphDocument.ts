// 定义本地画布图文档，校验节点关系并在文档与 React Flow 之间转换。
import type { CanvasContent } from './canvasContent'
import { assertMediaInputIds } from './canvasReferenceId'
import { collectCanvasConnections, type CanvasNodeConnections } from './canvasConnections'
import { getNodeRenderMetrics } from './nodeSizes'
import type { Edge, Node } from '@xyflow/react'
import { getTaskNodeSchema, normalizeTaskNodeKind } from './nodes/taskNodeSchema'

export type GraphStatus = 'idle' | 'queued' | 'generating' | 'success' | 'failed' | 'cancelled'
export type GraphNodeType = 'task' | 'group' | 'input' | 'output'
type GraphActionBase = {
  id: string
  label: string
  activeLabel?: string
  icon?: string
  display?: 'icon' | 'icon-label'
  dividerBefore?: boolean
  enabled?: boolean
  visible?: boolean
}
export type GraphLeafAction = GraphActionBase & { type: 'action'; behavior: 'execute'; executor: 'api' | 'client'; actionId: string }
export type GraphAction = GraphLeafAction | (GraphActionBase & { type: 'menu'; items: GraphLeafAction[] })

export type GraphPort = { id: string; direction: 'input' | 'output'; dataType: string; label?: string; accepts?: string[] }
export type GraphField = { field: string; label: string; control: string; enabled?: boolean; visible?: boolean; options?: Array<{ label: string; value: string | number | boolean }> }
export type GraphNodeAction = { id: string; label: string; icon?: string; dividerBefore: boolean; display?: 'icon' | 'icon-label'; activeLabel?: string }

type GraphNodeBase = {
  [key: string]: unknown
  version?: unknown
  id: string
  kind: string
  source?: string
  name: string
  position: { x: number; y: number }
  size: { width: number; height: number }
  is_asset_registered?: boolean | null
  isAssetRegistered?: boolean | null
  status: { state?: GraphStatus | null; job_id?: string | null; error?: string | { code: string; message: string; retryable: boolean; keys?: string[] | null } | null }
  connections: CanvasNodeConnections
  inputs: Record<string, unknown>
  content: CanvasContent
}

// 组根没有 group_id；普通节点必须有该字段，读写边界按 node_type 校验。
export type GraphNode = GraphNodeBase & { node_type: GraphNodeType; group_id?: string | null }

export type CanvasGraph = {
  format: 'canvas-graph'
  version?: unknown
  graphId: string
  revision: number
  name: string
  maxGroupDepth: 1
  viewport: { x: number; y: number; zoom: number }
  sceneCreationProgress?: unknown
  creationOptions: Array<{ id: string; label: string; nodeType: Exclude<GraphNodeType, 'group'>; kind: string; enabled: boolean }>
  canvasActions: GraphAction[]
  nodes: GraphNode[]
}

// 任务和 Entity 使用各自的固定句柄，输入输出节点由 React Flow 解析已挂载的句柄。
function getConnectionHandle(node: GraphNode, direction: 'sources' | 'targets'): string | undefined {
  if (node.node_type !== 'task') return undefined
  const handles = getTaskNodeSchema(node.kind).handles
  const handle = handles && !handles.dynamic ? handles[direction]?.[0] : undefined
  if (!handle) throw new Error(`节点缺少连线句柄：${node.id}/${direction}`)
  return handle.id
}

// 仅为两端存在的入线生成浏览器边；缺失对端静默跳过，保留有效引用的展示顺序。
export function toReactFlowEdges(graph: Pick<CanvasGraph, 'nodes'>): Edge[] {
  const byId = new Map(graph.nodes.map(node => [node.id, node]))
  return graph.nodes.flatMap(target => {
    const incoming = target.connections.incoming.slice().sort((a, b) => {
      if (a.order === b.order) return 0
      if (a.order === null) return 1
      if (b.order === null) return -1
      return a.order - b.order
    })
    return incoming.flatMap(ref => {
      const source = byId.get(ref.id)
      if (!source) return []
      return {
        id: JSON.stringify([source.id, target.id]), source: source.id, target: target.id, type: 'typed',
        sourceHandle: getConnectionHandle(source, 'sources'), targetHandle: getConnectionHandle(target, 'targets'),
        data: { role: ref.role, order: ref.order },
      }
    })
  })
}

// 投影正式画布并校验素材身份。空白模板在创建时另行清空占位，不经过这里的正式引用校验。
export function toReactFlowNodes(graph: Pick<CanvasGraph, 'nodes'>): Node[] {
  return graph.nodes.map(node => {
    assertMediaInputIds(node.inputs?.media_inputs)
    const data = graphNodeToRuntimeData(node)
    const metrics = node.node_type === 'task' ? getNodeRenderMetrics({ kind: node.kind, data, size: node.size }) : null
    const size = metrics || { w: node.size.width, h: node.size.height }
    return {
      id: node.id,
      type: node.node_type === 'group' ? 'groupNode' : node.node_type === 'task' ? 'taskNode' : 'ioNode',
      position: node.position,
      parentId: node.node_type === 'group' ? undefined : node.group_id ?? undefined,
      style: { width: metrics?.autoWidth ? undefined : size.w, height: metrics?.autoHeight ? undefined : size.h },
      data,
    }
  })
}

// 映射已有执行状态；Entity 的 null 原样保留，使未编辑状态在保存时仍为 null。
function graphNodeToStatus(state: GraphStatus | null | undefined) {
  return state === 'generating' ? 'running' : state === 'failed' ? 'error' : state === 'cancelled' ? 'canceled' : state
}

// 检查投影和保存实际读取的节点字段；缺失时报错，不借其他数据来源补齐。
function requireCurrentNode(node: GraphNode): void {
  for (const field of ['inputs', 'content', 'status', 'connections', 'position', 'size'] as const) {
    if (!isRecord(node[field])) throw new Error(`原节点缺少保存所需数据：${node.id}/${field}`)
  }
  if (typeof node.id !== 'string' || typeof node.name !== 'string' || typeof node.kind !== 'string' || typeof node.node_type !== 'string') {
    throw new Error(`原节点缺少名称或类型：${node.id}`)
  }
  if ((node.node_type === 'group' ? Object.prototype.hasOwnProperty.call(node, 'group_id') : node.group_id !== null && typeof node.group_id !== 'string') ||
    !Array.isArray(node.connections.incoming) || !Array.isArray(node.connections.outgoing) || !Array.isArray(node.content.results)
    || (node.content.selected_result_id !== null && typeof node.content.selected_result_id !== 'string')) {
    throw new Error(`原节点缺少分组或结果数据：${node.id}`)
  }
}

// 丢弃退役 Skill 字段与文本编辑器字段；旧完整 skills 仅迁移 key/name，保存统一使用 skill_refs。
export function withoutRetiredNodeFields(node: GraphNode): GraphNode {
  const { skill: _skill, skills: _skills, requiredSkills: _requiredSkills, ...fields } = node
  const { skill: _inputSkill, requiredSkills: _inputRequiredSkills, skills: legacySkills, ...inputs } = node.inputs
  // 仅兼容后端文档明确允许的旧完整 Skill 条目；不扫描正文推断位置。
  if (!('skill_refs' in inputs) && legacySkills) inputs.skill_refs = (legacySkills as Array<{ key: string; name: string }>).map(({ key, name }) => ({ key, name }))
  if (node.kind === 'text') {
    delete fields.textDocument
    delete inputs.textDocument
  }
  return { ...fields, inputs }
}

// 将完整协议节点投影为运行态并清理退役字段；Skill 仅保留在 inputs，缺少必需容器直接报错。
export function graphNodeToRuntimeData(node: GraphNode): Record<string, unknown> {
  requireCurrentNode(node)
  node = withoutRetiredNodeFields(node)
  const inputs = { ...node.inputs }
  const { skill_refs: _skillRefs, ...displayInputs } = inputs
  return {
    ...displayInputs,
    label: node.name,
    kind: node.kind,
    source: node.source,
    inputs,
    connections: node.connections,
    prompt: inputs.prompt,
    version: node.version,
    persistedSize: { ...node.size },
    ...(node.kind === 'video' ? { videoTaskId: node.status.job_id } : { taskId: node.status.job_id }),
    // 原节点作为保存基线；运行态展示字段不能反向覆盖未编辑的服务端内容。
    graphNode: node,
    status: graphNodeToStatus(node.status.state),
    lastError: node.status.error,
    content: node.content,
  }
}

// 只识别实际对象，不把缺失或非法容器转换为空对象。
function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

// 只转换已知运行态别名，未知值直接报错，不推测为 idle。
function readStatus(value: unknown): GraphStatus {
  if (value === 'running') return 'generating'
  if (value === 'error') return 'failed'
  if (value === 'canceled') return 'cancelled'
  if (value === 'idle' || value === 'queued' || value === 'success' || value === 'generating' || value === 'failed' || value === 'cancelled') return value
  throw new Error('节点运行状态无效，无法保存')
}

// 从编辑器生成内部图；保留原始扩展字段，模式与参数以当前输入为准，并清除退役 Skill 字段。
export function fromReactFlowGraph(input: {
  nodes: Node[]
  edges: Edge[]
  graphId: string
  name: string
  viewport: CanvasGraph['viewport']
  previous?: CanvasGraph | null
}): CanvasGraph {
  const { nodes, edges, previous } = input
  const connections = collectCanvasConnections(nodes, edges)
  const graphNodes: GraphNode[] = nodes.map(node => {
    const data = node.data
    if (!isRecord(data.graphNode)) throw new Error(`节点缺少完整原始数据：${node.id}`)
    const sourceNode = data.graphNode as GraphNode
    requireCurrentNode(sourceNode)
    if (!isRecord(data.inputs) || !isRecord(data.content) || !isRecord(data.connections) || !isRecord(data.persistedSize) || typeof data.label !== 'string') {
      throw new Error(`节点运行态缺少保存所需数据：${node.id}`)
    }
    const groupId = typeof node.parentId === 'string' ? node.parentId : null
    const { node_type: nodeType, kind } = sourceNode
    // 运行态尺寸随撤销快照恢复，不能优先使用已被后续保存推进的服务端缓存。
    const persistedSize = nodeType === 'group' && typeof node.style?.width === 'number' && typeof node.style?.height === 'number'
      ? { ...data.persistedSize, width: node.style.width, height: node.style.height }
      : data.persistedSize as GraphNode['size']
    // 原始扩展字段继续保留；模式和参数由控件完整替换，删除后不能从原始基线补回。
    const inputs = { ...sourceNode.inputs, ...data.inputs }
    assertMediaInputIds(inputs.media_inputs)
    for (const key of ['capability', 'parameters']) {
      if (!Object.prototype.hasOwnProperty.call(data.inputs, key)) delete inputs[key]
    }
    if (typeof data.prompt === 'string' && data.prompt !== sourceNode.inputs.prompt
      && inputs.prompt === sourceNode.inputs.prompt) inputs.prompt = data.prompt
    const content = { ...sourceNode.content, ...data.content } as CanvasContent
    const status = sourceNode.status
    const jobId = nodeType === 'task' ? (kind === 'video' ? data.videoTaskId : data.taskId) : undefined
    const state = data.status !== graphNodeToStatus(status?.state) ? readStatus(data.status) : status?.state
    return withoutRetiredNodeFields({
      ...sourceNode,
      id: node.id,
      version: data.version,
      node_type: nodeType,
      kind,
      ...(typeof data.source === 'string' ? { source: data.source } : null),
      name: data.label,
      // 组根的字段在运行态和持久化图中都必须保持缺席。
      ...(nodeType === 'group' ? {} : { group_id: groupId }),
      position: { ...sourceNode.position, x: node.position.x, y: node.position.y },
      size: { ...persistedSize },
      status: {
        ...status,
        ...(state !== undefined ? { state } : {}),
        ...(typeof jobId === 'string' || jobId === null ? { job_id: jobId } : {}),
        ...(data.lastError !== undefined ? { error: data.lastError as GraphNode['status']['error'] } : {}),
      },
      connections: connections.get(node.id)!,
      inputs,
      content,
    })
  })
  return {
    format: 'canvas-graph',
    ...(previous ? { version: previous.version } : null),
    graphId: input.graphId,
    revision: previous?.revision || 0,
    name: input.name,
    maxGroupDepth: 1,
    viewport: input.viewport,
    ...(previous?.sceneCreationProgress !== undefined ? { sceneCreationProgress: previous.sceneCreationProgress } : null),
    creationOptions: previous?.creationOptions || [],
    canvasActions: previous?.canvasActions || [],
    nodes: graphNodes,
  }
}

// 在保存与回读前校验字段、节点身份和有效连线；缺失对端及单边记录不阻断整图。
export function validateCanvasGraph(graph: CanvasGraph): string[] {
  const errors: string[] = []
  if (graph.format !== 'canvas-graph') errors.push('画布格式无效')
  if (graph.maxGroupDepth !== 1) errors.push('只允许一层分组')
  const invalidGraphKey = Object.keys(graph).find(key => !['format', 'version', 'graphId', 'revision', 'name', 'maxGroupDepth', 'viewport', 'sceneCreationProgress', 'creationOptions', 'canvasActions', 'nodes'].includes(key))
  if (invalidGraphKey) errors.push(`画布字段无效：${invalidGraphKey}`)
  if (!Array.isArray(graph.nodes)) return [...errors, '节点列表无效']
  return errors.concat(validateCanvasNodes(graph.nodes))
}

// 校验节点身份与图关系，连接字段直接使用；Entity 内容直接保留服务端 results。
export function validateCanvasNodes(batch: readonly GraphNode[]): string[] {
  const errors: string[] = []
  for (const node of batch) {
    if (!node || typeof node !== 'object') { errors.push('节点结构无效'); continue }
    if (typeof node.id !== 'string' || !node.id.trim()) errors.push('画布节点 ID 不能为空')
    // 明确退役的节点容器仍属协议错误；其余服务端扩展字段不因前端未识别而丢弃。
    for (const field of ['ports', 'ui']) if (field in node) errors.push(`节点字段无效：${node.id}/${field}`)
    if (node.node_type === 'task' && node.kind !== 'entity' && !normalizeTaskNodeKind(node.kind)) errors.push(`未注册的任务节点类型：${node.kind}`)
    // 空引用无法表示真实对端；仍拒绝模板占位，避免加载时静默丢失连接。
    if ([...node.connections.incoming, ...node.connections.outgoing].some(ref => !ref.id?.trim())) {
      errors.push(`节点连线身份无效：${node.id}/connections`)
    }
  }
  if (errors.length) return errors
  const nodes = new Map<string, GraphNode>()
  type Ref = CanvasNodeConnections['incoming'][number]
  const pairs = new Map<string, { source: string; target: string; incoming?: Ref; outgoing?: Ref }>()
  for (const node of batch) {
    if (nodes.has(node.id)) errors.push(`重复节点 ID：${node.id}`)
    nodes.set(node.id, node)
  }
  for (const node of batch) {
    if (node.node_type === 'group' && Object.prototype.hasOwnProperty.call(node, 'group_id')) errors.push(`组节点不能有 group_id：${node.id}`)
    if (node.group_id && nodes.get(node.group_id)?.node_type !== 'group') errors.push(`父组无效：${node.id}`)
    for (const direction of ['incoming', 'outgoing'] as const) {
      for (const ref of node.connections[direction]) {
        const source = direction === 'incoming' ? ref.id : node.id
        const target = direction === 'outgoing' ? ref.id : node.id
        if (!nodes.has(ref.id)) continue
        if (source === target) errors.push(`节点不能连接自身：${source}`)
        // 同一对端 ID 可以出现在不同节点上，按有向节点对匹配两端记录。
        const key = JSON.stringify([source, target])
        const pair = pairs.get(key) ?? { source, target }
        if (pair[direction]) errors.push(`重复连接节点：${source} → ${target}`)
        pair[direction] = ref
        pairs.set(key, pair)
      }
    }
  }
  for (const { source, target, incoming, outgoing } of pairs.values()) {
    if (incoming && outgoing && (incoming.role !== outgoing.role || incoming.order !== outgoing.order)) errors.push(`连线两端角色或顺序不一致：${source} → ${target}`)
  }
  const visited = new Set<string>()
  const visiting = new Set<string>()
  // 与展示一致，以有效 incoming 建立有向关系；过期 outgoing 不参与成环判断。
  const outgoingIds = new Map(batch.map(node => [node.id, [] as string[]]))
  for (const { source, target, incoming } of pairs.values()) if (incoming) outgoingIds.get(source)!.push(target)
  // 沿实际展示方向检查环，单边入线也必须遵守该约束。
  const hasCycle = (id: string): boolean => {
    if (visiting.has(id)) return true
    if (visited.has(id)) return false
    visiting.add(id)
    for (const target of outgoingIds.get(id)!) {
      if (hasCycle(target)) return true
    }
    visiting.delete(id)
    visited.add(id)
    return false
  }
  if (batch.some(node => hasCycle(node.id))) errors.push('连线不能形成环')
  return errors
}

// 删除节点和所属组成员，仅清除剩余节点指向它们的引用，保留连接容器的其他服务端字段。
export function removeGraphNode(graph: CanvasGraph, nodeId: string): CanvasGraph {
  const removed = new Set([nodeId])
  const node = graph.nodes.find(item => item.id === nodeId)
  if (node?.node_type === 'group') {
    graph.nodes.filter(item => item.group_id === nodeId).forEach(item => removed.add(item.id))
  }
  return {
    ...graph,
    nodes: graph.nodes.filter(item => !removed.has(item.id)).map(item => ({
      ...item,
      connections: {
        ...item.connections,
        incoming: item.connections.incoming.filter(connection => !removed.has(connection.id)),
        outgoing: item.connections.outgoing.filter(connection => !removed.has(connection.id)),
      },
    })),
  }
}

// 解组时保留成员并将相对坐标还原为画布坐标，清除成员归属。
export function ungroupGraphNode(graph: CanvasGraph, groupId: string): CanvasGraph {
  const group = graph.nodes.find(node => node.id === groupId && node.node_type === 'group')
  if (!group) return graph
  const withoutGroup = removeGraphNode({ ...graph, nodes: graph.nodes.map(node => node.group_id === groupId ? { ...node, group_id: null } : node) }, groupId)
  return {
    ...withoutGroup,
    nodes: withoutGroup.nodes.map(node => graph.nodes.find(original => original.id === node.id)?.group_id === groupId ? {
      ...node,
      position: { x: node.position.x + group.position.x, y: node.position.y + group.position.y },
    } : node),
  }
}
