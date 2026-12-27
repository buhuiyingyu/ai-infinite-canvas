// 初始化画布连线的角色与顺序，定义连接引用并将有向边同步到两端节点。
import type { Edge, Node } from '@xyflow/react'
import { isCanvasUploadPlaceholder } from './import/canvasUploadPlaceholder'
import type { CanvasGenerationNode } from '@/api/canvasGeneration'
import { removeNodePromptSources } from './nodes/function/nodePromptReferences'

type ConnectionRef = { id: string; role: string; order: number | null; [key: string]: unknown }
export type CanvasNodeConnections = { incoming: ConnectionRef[]; outgoing: ConnectionRef[]; [key: string]: unknown }

// 一次遍历为每个受影响目标的正式入线独立编号，批量断线时不反复扫描整图。
export function numberCanvasTargetEdges(nodes: Node[], edges: Edge[], target: string | ReadonlySet<string>): Edge[] {
  const placeholders = new Set(nodes.filter(isCanvasUploadPlaceholder).map(node => node.id))
  const targets = typeof target === 'string' ? new Set([target]) : target
  const orders = new Map<string, number>()
  return edges.map(edge => {
    if (!targets.has(edge.target) || placeholders.has(edge.source) || placeholders.has(edge.target)) return edge
    const order = orders.get(edge.target) ?? 0
    orders.set(edge.target, order + 1)
    return { ...edge, data: { ...edge.data, order } }
  })
}

// 按本次断开的边身份与端点筛选，保留旧快照中同 ID 但改接前指向其他节点的边。
export function removeCanvasConnections(nodes: Node[], edges: Edge[], removed: ReadonlyMap<string, Edge>): Edge[] {
  const targets = new Set<string>()
  const kept = edges.filter(edge => {
    const match = removed.get(edge.id)
    if (!match || match.source !== edge.source || match.target !== edge.target) return true
    targets.add(edge.target)
    return false
  })
  return targets.size ? numberCanvasTargetEdges(nodes, kept, targets) : edges
}

// 新连线的角色取来源节点 kind；改接时也用新来源初始化，避免沿用旧边角色。
export function appendCanvasConnection(nodes: Node[], edges: Edge[], edge: Edge): Edge[] {
  const kind = nodes.find(node => node.id === edge.source)?.data.kind
  if (typeof kind !== 'string' || !kind) throw new Error(`连线来源节点缺少类型：${edge.source}`)
  return numberCanvasTargetEdges(nodes, [...edges, { ...edge, data: { ...edge.data, role: kind, order: 0 } }], edge.target)
}

// 在现有节点之间添加有向边前检查目标能否回到来源，拖线预检与 Store 提交共用。
export function wouldCreateCanvasCycle(nodes: Node[], edges: Edge[], source: string, target: string): boolean {
  return collectCanvasReachableIds(nodes, edges, target, source).has(source)
}

// 批量连入同一目标时只需遍历一次下游。单线检查找到指定来源即可提前结束。
export function collectCanvasReachableIds(nodes: Node[], edges: Edge[], target: string, stopAt?: string): Set<string> {
  const outgoing = new Map(nodes.map(node => [node.id, [] as string[]]))
  const visited = new Set<string>()
  if (!outgoing.has(target) || (stopAt !== undefined && !outgoing.has(stopAt))) return visited
  for (const edge of edges) {
    if (outgoing.has(edge.target)) outgoing.get(edge.source)?.push(edge.target)
  }
  const pending = [target]
  while (pending.length) {
    const id = pending.pop()!
    if (visited.has(id)) continue
    visited.add(id)
    if (id === stopAt) break
    pending.push(...outgoing.get(id)!)
  }
  return visited
}

// 比较连接内容，避免选择、移动等无关图更新触发节点重新渲染。
function sameRefs(current: ConnectionRef[] | undefined, next: ConnectionRef[]): boolean {
  return Array.isArray(current) && current.length === next.length
    && current.every((item, index) => item.id === next[index].id && item.role === next[index].role && item.order === next[index].order)
}

// 入线和出线各有自己的数组顺序。重建浏览器边时保留原引用次序，显式调整入线顺序时采用编辑后的排列。
function keepPeerSequence(next: ConnectionRef[], previous: ConnectionRef[] | undefined, direction: 'incoming' | 'outgoing') {
  if (!Array.isArray(previous) || next.length < 2 || next.every((ref, index) => ref.id === previous[index]?.id)) return next
  const remaining = new Map(next.map(ref => [ref.id, ref]))
  if (remaining.size !== next.length) return next // 重复引用交给图校验报告，不能在排序时去重。
  const ordered: ConnectionRef[] = []
  for (const old of previous) {
    const ref = remaining.get(old.id)
    if (!ref) continue
    if (direction === 'incoming' && ref.order !== old.order) return next
    ordered.push(ref)
    remaining.delete(old.id)
  }
  return [...ordered, ...remaining.values()]
}

// 连线关系可编辑，但服务端在连接容器和引用上返回的附加字段必须随原引用保留。
function retainConnectionFields(next: ConnectionRef[], previous: ConnectionRef[] | undefined): ConnectionRef[] {
  if (!next.length || !previous?.length) return next
  const byId = new Map(previous.map(ref => [ref.id, ref]))
  return next.map(ref => ({ ...byId.get(ref.id), ...ref }))
}

// 从完整运行态的有效边生成双方引用；缺失端点和上传占位静默跳过，字段结构仍须合法。
export function collectCanvasConnections(nodes: readonly Node[], edges: readonly Edge[]) {
  // 只给正式节点建索引，缺少任一端点的边（包括占位预览边）都不参与同步。
  const connections = new Map<string, CanvasNodeConnections>()
  for (const node of nodes) {
    if (!isCanvasUploadPlaceholder(node)) connections.set(node.id, { incoming: [], outgoing: [] })
  }
  for (const edge of edges) {
    const source = connections.get(edge.source)
    const target = connections.get(edge.target)
    if (!source || !target) continue
    const { role, order } = edge.data ?? {}
    if (typeof role !== 'string' || (order !== null && (typeof order !== 'number' || !Number.isInteger(order)))) {
      throw new Error(`连线角色或顺序无效：${edge.source} → ${edge.target}`)
    }
    source.outgoing.push({ id: edge.target, role, order })
    target.incoming.push({ id: edge.source, role, order })
  }
  for (const node of nodes) {
    if (!connections.has(node.id)) continue
    const previous = node.data.connections as CanvasNodeConnections | undefined
    if (!previous || !Array.isArray(previous.incoming) || !Array.isArray(previous.outgoing)) throw new Error(`节点缺少 connections：${node.id}`)
    const next = connections.get(node.id)!
    // 调用方传入合并后的画布；不把缺失对端的历史引用重新带入保存数据。
    connections.set(node.id, { ...previous,
      incoming: keepPeerSequence(retainConnectionFields(next.incoming, previous.incoming), previous.incoming, 'incoming'),
      outgoing: keepPeerSequence(retainConnectionFields(next.outgoing, previous.outgoing), previous.outgoing, 'outgoing'),
    })
  }
  return connections
}

// 断线时按实际节点输入解除来源的所有正文位置，再删除槽位；不读取空白模板的占位范围。
function removeDisconnectedMediaInputs(node: Node, removed: ReadonlySet<string>): Node {
  const inputs = node.data.inputs as Partial<CanvasGenerationNode['inputs']> | undefined
  if (!removed.size || !Array.isArray(inputs?.media_inputs)) return node
  if (!inputs.media_inputs.some(ref => removed.has(ref.id))) return node
  const prompt = typeof inputs.prompt === 'string' ? inputs.prompt : ''
  const value = removeNodePromptSources(prompt, inputs.media_inputs, removed, inputs.skill_refs)
  const nextInputs = { ...inputs, ...(value.skillRefs ? { skill_refs: value.skillRefs } : {}), ...(value.prompt !== prompt ? { prompt: value.prompt } : {}), media_inputs: value.mediaInputs }
  const graphNode = node.data.graphNode as Record<string, unknown> | undefined
  return { ...node, data: { ...node.data, ...(value.prompt !== prompt ? { prompt: value.prompt } : {}), inputs: nextInputs,
    ...(graphNode ? { graphNode: { ...graphNode, inputs: nextInputs } } : {}) } }
}

// 运行态和原图共用同一份连接数据，保留断线清理后的正文和输入。
function withNodeConnections(node: Node, connections: CanvasNodeConnections): Node {
  const graphNode = node.data.graphNode as Record<string, unknown> | undefined
  return { ...node, data: { ...node.data, connections,
    ...(graphNode ? { graphNode: { ...graphNode, connections } } : {}) } }
}

// 在一次 Store 更新中同步运行态与原图的两端引用并清理断线槽位，保持未变节点的对象身份。
export function syncCanvasNodeConnections(nodes: Node[], edges: Edge[], previousEdges?: Edge[]): Node[] {
  // 展示选中态不表示用户改线，保留接口原有的单边引用供后续节点补齐。
  if (previousEdges && previousEdges.length === edges.length && previousEdges.every((edge, index) =>
    edge.source === edges[index].source && edge.target === edges[index].target
    && edge.data?.role === edges[index].data?.role && edge.data?.order === edges[index].data?.order)) return nodes
  const connections = collectCanvasConnections(nodes, edges)
  let changed = false
  const next = nodes.map(node => {
    const value = connections.get(node.id)
    if (!value) return node
    const current = node.data.connections as CanvasNodeConnections | undefined
    if (sameRefs(current?.incoming, value.incoming) && sameRefs(current?.outgoing, value.outgoing)) return node
    changed = true
    const removed = new Set(current?.incoming.map(ref => ref.id))
    for (const ref of value.incoming) removed.delete(ref.id)
    return withNodeConnections(removeDisconnectedMediaInputs(node, removed), value)
  })
  return changed ? next : nodes
}

// 节点增删时维护对端连接及已删除来源的槽位；未出现过的远端引用暂留。
export function maintainCanvasNodeConnections(before: readonly Node[], next: Node[]): Node[] {
  const nodeIds = new Set(next.map(node => node.id))
  const removed = new Set<string>()
  for (const node of before) {
    if (!nodeIds.has(node.id)) removed.add(node.id)
  }

  // 已加载目标的入线决定关系和角色。按目标出现顺序建反向索引，避免为每条入线重扫来源的全部出线。
  const outgoingBySource = new Map<string, Map<string, ConnectionRef>>()
  for (const target of next) {
    const current = target.data.connections as CanvasNodeConnections | undefined
    for (const ref of current?.incoming ?? []) {
      if (!nodeIds.has(ref.id)) continue
      let targets = outgoingBySource.get(ref.id)
      if (!targets) outgoingBySource.set(ref.id, targets = new Map())
      targets.set(target.id, ref)
    }
  }

  let changed = false
  const result = next.map(node => {
    const cleaned = removeDisconnectedMediaInputs(node, removed)
    const current = node.data.connections as CanvasNodeConnections | undefined
    const incoming = (current?.incoming ?? []).filter(ref => !removed.has(ref.id))
    const targets = outgoingBySource.get(node.id)
    const outgoing: ConnectionRef[] = []
    const retained = new Set<string>()
    // 已有出线保留各自的顺序和扩展字段。未加载的对端只有在本次明确删除时才移除。
    for (const ref of current?.outgoing ?? []) {
      const link = targets?.get(ref.id)
      if (link) {
        retained.add(ref.id)
        outgoing.push({ ...ref, role: link.role, order: link.order })
      } else if (!nodeIds.has(ref.id) && !removed.has(ref.id)) {
        outgoing.push(ref)
      }
    }
    if (targets) {
      for (const [id, ref] of targets) {
        if (!retained.has(id)) outgoing.push({ id, role: ref.role, order: ref.order })
      }
    }
    if (cleaned === node && sameRefs(current?.incoming, incoming) && sameRefs(current?.outgoing, outgoing)) return node
    changed = true
    return withNodeConnections(cleaned, { ...current, incoming, outgoing })
  })
  return changed ? result : next
}
