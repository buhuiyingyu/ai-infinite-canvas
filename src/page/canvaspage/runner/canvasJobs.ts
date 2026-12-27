// 统一画布 Job 的即时加载、批量查询、重试受理、完整卡片回写与刷新恢复。
import { requestCanvasNodeFocus, captureCanvasInteraction, beginCanvasNodeFocusBatch, resolveCanvasFocusBatch, type CanvasNodeInsertion } from '../canvasNodeFocus'
import { placeConnectedCanvasNodes, placeNewCanvasNodes, layoutCanvasBatch, layoutCanvasInsertion, replaceCanvasPlacementId } from '../canvasPlacement'
import type { Edge, Node } from '@xyflow/react'
import { queryCanvasJobs, type CanvasJobItem, type CanvasJobState, type CanvasMediaInput } from '@/api/canvasGeneration'
import { matchesMentionRange } from '../chat/museRefs'
import { assertMediaInputIds } from '../canvasReferenceId'
import { toast } from '@/components/toast'
import { useRFStore, computeContextAwarePosition, autoFitGroupNodes } from '@/stores/canvasStore'
import { useCanvasJobStore } from '@/stores/canvasJobStore'
import { useUIStore } from '@/stores/uiStore'
import { collectCanvasConnections, maintainCanvasNodeConnections, syncCanvasNodeConnections } from '../canvasConnections'
import { getNodeAbsPosition } from '../utils/nodeBounds'
import { groupDataToGraphNode, type CanvasGroupData } from '../canvasGroupData'
import { toReactFlowNodes, type GraphNode } from '../graphDocument'
import { CANVAS_JOB_PLACEHOLDER, isCanvasUploadPlaceholder } from '../import/canvasUploadPlaceholder'
import { estimateNodeRenderSize } from '../nodeSizes'
import { chatStorageKey, readChatStorage, writeChatStorage } from '../chat/chatStorage'
import { isJobNotFound, isJobSuppressed, setJobSuppression } from './canvasJobIntent'
import { useAuth } from '@/stores/authStore'
import { createCanvasJobPolling, hasJobNotFound, type CanvasJobQueryResult } from './canvasJobPolling'
import { findBlockingChatCancellation, subscribeChatCancellations } from '../chat/chatCancellationState'

export type CanvasJobReceipt = { jobId: string; nodeId?: string; kind?: string; toolCallId?: string; requireExistingNode?: boolean }
export type CanvasJobScope = {
  canvasProjectId?: string; canvasFlowId?: string; sessionKey?: string; runId?: string; toolCallId?: string
  // 仅供接续流的新增占位和后续身份替换定位，不进入任务日志。
  focusJobIds?: ReadonlySet<string>
} & CanvasNodeInsertion
type JournalEntry = CanvasJobReceipt & Pick<CanvasJobScope, 'canvasProjectId' | 'canvasFlowId' | 'sessionKey' | 'runId' | 'toolCallId'> & {
  queryError?: ReturnType<typeof generationErrorDetail>; position?: { x: number; y: number }
  retry?: { previousJobId: string; state: CanvasJobState }
}
import { generationErrorDetail } from './generationError'

type TrackedJob = { entry: JournalEntry; scope: CanvasJobScope; scopeKey: string; key: string; fingerprint: string }
type CanvasSnapshot = { nodes: Node[]; edges: Edge[] }
const polling = new Map<string, ReturnType<typeof createCanvasJobPolling<TrackedJob>>>()
const singleQueries = new Map<string, AbortController>()

// Job 日志按画布保存；身份未知时不读取其他画布的任务。
function journalKey(scope: CanvasJobScope): string {
  return chatStorageKey('canvas-jobs', scope.canvasProjectId ?? '', scope.canvasFlowId ?? '')
}

// 清单与查询共用同一个运行态键，隔离不同用户、项目和画布中的同名 Job。
export function canvasJobRecordKey(scope: CanvasJobScope, jobId: string): string {
  return JSON.stringify([journalKey(scope), jobId])
}

// 只读取当前协议的 Job 身份；损坏项不影响同画布其他任务恢复。
function readEntries(scope: CanvasJobScope): JournalEntry[] {
  const raw = readChatStorage(journalKey(scope))
  return Array.isArray(raw) ? raw.filter((entry): entry is JournalEntry => entry && typeof entry === 'object'
    && typeof entry.jobId === 'string' && Boolean(entry.jobId)
    && (!entry.nodeId || typeof entry.nodeId === 'string') && (!entry.kind || typeof entry.kind === 'string')) : []
}

// 保存受理身份与所属 Chat 轮次；旧版查询错误经接口确认解除时也要更新日志。
function remember(entry: JournalEntry): void {
  const entries = readEntries(entry)
  const index = entries.findIndex(item => item.jobId === entry.jobId)
  if (index >= 0 && !entry.queryError && !entries[index].queryError && JSON.stringify(entries[index].position) === JSON.stringify(entry.position)
    && JSON.stringify(entries[index].retry) === JSON.stringify(entry.retry)
    && entries[index].sessionKey === entry.sessionKey && entries[index].runId === entry.runId) return
  if (index >= 0) entries[index] = { ...entries[index], ...entry }
  else entries.push(entry)
  if (!writeChatStorage(journalKey(entry), entries)) toast('任务身份暂未保存，刷新后可能无法恢复', 'warning')
}

// 用已有节点或纯界面占位呈现受理状态；先沿用恢复坐标，新占位按当前上游右侧双列续排。
function showLoading(entry: JournalEntry, scope: CanvasJobScope = entry): string | undefined {
  const store = useRFStore.getState()
  const existing = store.nodes.find(node => node.id === entry.nodeId || node.data.jobId === entry.jobId
    || (node.data.graphNode as GraphNode | undefined)?.status?.job_id === entry.jobId)
  if (existing) {
    // 同一 Job 的重复回执不能把查询得到的生成中、失败或取消状态重置为排队。
    if ((existing.data.jobId ?? (existing.data.graphNode as GraphNode | undefined)?.status?.job_id) !== entry.jobId) {
      store.patchNodeDataWithoutHistory(existing.id, { status: 'queued', jobId: entry.jobId, taskId: entry.jobId, jobSyncError: null, lastError: null })
      useUIStore.getState().setDirty(true)
    }
    return
  }
  // 正式清单的节点由待确认卡落位，删除后不得创建 Job 占位复活目标。
  if (entry.requireExistingNode) return
  const size = estimateNodeRenderSize({ kind: entry.kind })
  const position = entry.position ?? scope.batch?.anchor ?? computeContextAwarePosition(store.nodes, size)
  const placeholder: Node = { id: `canvas-job:${entry.jobId}`, type: 'jobNode', position,
    style: { width: size.w, height: size.h },
    data: { [CANVAS_JOB_PLACEHOLDER]: true, kind: entry.kind ?? '', jobId: entry.jobId, status: 'queued', jobSyncError: null, lastError: null } }
  // 有上游时重新读取其绝对位置；只有无上游的回执才共用发送时的锚点和本轮游标。
  const batch = scope.batch
  const [placed] = placeNewCanvasNodes(store.nodes, [placeholder], entry.position ? { mode: 'exact' }
    : batch?.sourceIds?.length ? { sourceIds: batch.sourceIds }
    : batch ? { anchor: batch.anchor, sequence: batch.sequence ??= { slots: [] } } : undefined)
  entry.position = placed.position
  useRFStore.setState({ nodes: [...store.nodes, placed],
    ...(scope.origin === 'restore' ? {} : { historyPast: [...store.historyPast,
      structuredClone({ nodes: store.nodes, edges: store.edges })].slice(-50), historyFuture: [] }),
  })
  return placed.id
}

// 同一节点保留最新布局；新增根卡片围绕占位展开，组成员保留服务端相对位置。
function layoutNode(raw: CanvasJobItem['result_graph']['nodes'][number], current: Node | undefined, anchor: Node | undefined): GraphNode {
  const size = current?.data.persistedSize as GraphNode['size'] | undefined
  const estimated = estimateNodeRenderSize({ kind: raw.kind, size: raw.size })
  const origin = anchor?.position ?? computeContextAwarePosition(useRFStore.getState().nodes, estimated)
  const position = current?.position ?? (raw.group_id ? raw.position : origin)
  const laidOut = { ...raw, version: current?.data.version as number | undefined ?? raw.version, position, size: size ?? { width: estimated.w, height: estimated.h },
    ...(raw.node_type === 'group' ? {} : { group_id: current ? current.parentId ?? null : raw.group_id ?? null }) }
  return raw.node_type === 'group' ? groupDataToGraphNode(laidOut as unknown as CanvasGroupData) : laidOut as GraphNode
}

// 从合并画布的有效入线建立展示边；缺失对端和仅剩 outgoing 的过期关系不恢复。
function resultEdges(nodes: GraphNode[], available: Set<string>): Edge[] {
  const edges = new Map<string, Edge>()
  for (const target of nodes) for (const ref of target.connections.incoming) {
    if (!available.has(ref.id)) continue
    const id = JSON.stringify([ref.id, target.id])
    edges.set(id, { id, source: ref.id, target: target.id, type: 'typed', data: { role: ref.role, order: ref.order } })
  }
  return [...edges.values()]
}

// 同一任务只为双方都能唯一确定的来源补回位置，多槽位无法确定对应关系时原样保留回执。
function preserveJobMentionRanges(current: Node, result: GraphNode['inputs']): GraphNode['inputs'] {
  const before = current.data.inputs as { prompt?: string; media_inputs?: CanvasMediaInput[] } | undefined
  const prompt = before?.prompt
  const previous = before?.media_inputs
  assertMediaInputIds(previous)
  assertMediaInputIds(result.media_inputs)
  if (!prompt || prompt !== result.prompt || !previous?.length || !result.media_inputs) return result
  const refs = result.media_inputs as CanvasMediaInput[]
  const media = refs.map(ref => {
    const slots = previous.filter(item => item.id === ref.id)
    if (slots.length !== 1 || slots[0].type !== ref.type || refs.filter(other => other.id === ref.id).length !== 1) return ref
    const saved = slots[0].range
    if (!saved || saved.length <= (ref.range?.length ?? 0) || !saved.every(pair => matchesMentionRange(prompt, ref.name, pair))) return ref
    // 服务端重新指定了位置时尊重回执，不能将另一次编辑的引用混入本次结果。
    if (ref.range?.some(pair => !saved.some(([start, end]) => start === pair[0] && end === pair[1]))) return ref
    return { ...ref, range: structuredClone(saved) }
  })
  return { ...result, media_inputs: media }
}

// 投影单项卡片，主卡占据预留位置，其他根卡先按批次展开，合并入线后再确定新增下游的位置。
function projectCard(item: CanvasJobItem, entry: JournalEntry, store: CanvasSnapshot, preserveEdits = false): CanvasSnapshot {
  const raw = (item.result_graph?.nodes ?? []).map(node => {
    const current = store.nodes.find(old => old.id === node.id && !isCanvasUploadPlaceholder(old))
    // 刷新后任务身份仍在原始节点中，与轮询的 active 判断使用同一来源。
    const jobId = current?.data.jobId ?? (current?.data.graphNode as GraphNode | undefined)?.status?.job_id
    if (!preserveEdits && current && node.node_type === 'task' && node.id === entry.nodeId && jobId === entry.jobId && node.inputs) {
      return { ...node, inputs: preserveJobMentionRanges(current, node.inputs) }
    }
    // 历史快照同步结果，但用户可撤销的输入、名称和连线仍取该快照。
    return preserveEdits && current && node.node_type !== 'group' ? { ...node,
      name: String(current.data.label ?? node.name ?? ''), inputs: current.data.inputs as GraphNode['inputs'],
      connections: current.data.connections as GraphNode['connections'] } : node
  })
  if (!raw.length) return store
  const placeholder = store.nodes.find(node => node.id === `canvas-job:${entry.jobId}`)
  const existing = store.nodes.find(node => node.id === item.node_id)
  const anchor = placeholder ?? existing
  const graphNodes = raw.map(node => layoutNode(node,
    store.nodes.find(old => old.id === node.id) ?? (node.id === item.node_id && node.node_type !== 'group' ? placeholder : undefined), anchor))
  let converted = toReactFlowNodes({ nodes: graphNodes })
  // 新组成员的空布局仅在首次投影时排列；已放置或显式坐标的成员不重排。
  for (const group of converted.filter(node => node.type === 'groupNode')) {
    const unplaced = converted.filter(node => node.parentId === group.id && !store.nodes.some(old => old.id === node.id)
      && raw.some(value => value.id === node.id && (value.position.x === null || value.position.y === null)))
    const arrangedChildren = layoutCanvasBatch(unplaced.map(node => ({ ...node, parentId: undefined })), { x: 64, y: 32 })
    const childPositions = new Map(arrangedChildren.map(node => [node.id, node.position]))
    converted = converted.map(node => childPositions.has(node.id) ? { ...node, position: childPositions.get(node.id)! } : node)
  }
  const newRoots = converted.filter(node => !node.parentId && !store.nodes.some(old => old.id === node.id))
  const anchorPosition = anchor && getNodeAbsPosition(anchor, new Map(store.nodes.map(node => [node.id, node])))
  const insertionAnchor = anchorPosition ?? entry.position ?? computeContextAwarePosition(store.nodes)
  // 回执中的主卡不一定排在首位。仅在布局时为它预留首格，提交顺序仍取返回数组。
  const main = newRoots.find(node => node.id === item.node_id)
  const ordered = main && (anchor || entry.position) ? [main, ...newRoots.filter(node => node !== main)] : newRoots
  const layoutRoots = anchor && !main ? [{ ...anchor, parentId: undefined, position: insertionAnchor }, ...ordered] : ordered
  const arranged = entry.sessionKey
    ? layoutCanvasInsertion(layoutRoots, insertionAnchor)
    : layoutCanvasBatch(ordered, insertionAnchor)
  const positions = new Map(arranged.filter(node => newRoots.some(root => root.id === node.id)).map(node => [node.id, node.position]))
  const fresh = converted.map(node => positions.has(node.id) ? { ...node, position: positions.get(node.id)! } : node)
  const replacedIds = new Set(graphNodes.map(node => node.id))
  const oldJobNodes = new Set(store.nodes.filter(node => node.data.jobId === entry.jobId && !isCanvasUploadPlaceholder(node)).map(node => node.id))
  const survivors = store.nodes.filter(node => node !== placeholder && !replacedIds.has(node.id) && !oldJobNodes.has(node.id))
  const projected = fresh.map(node => {
    const old = store.nodes.find(current => current.id === node.id)
    return { ...node, selected: old?.selected ?? (node.id === item.node_id ? anchor?.selected : undefined),
      data: { ...node.data, jobId: entry.jobId,
        ...(node.type === 'groupNode' ? { status: item.state === 'generating' ? 'running' : item.state === 'failed' ? 'error' : item.state === 'cancelled' ? 'canceled' : item.state } : {}) } }
  })
  // 占位替换和后续轮询不是重新摆放；组根的替换也保留成员相对位置。
  const preservedIds = new Set(projected.filter(node => store.nodes.some(old => old.id === node.id)
    || (anchor && node.id === item.node_id) || node.parentId).map(node => node.id))
  // sessionKey 随聊天 Job 日志保留，实时结果与恢复结果使用相同的精确放置规则。
  const placed = placeNewCanvasNodes([...survivors, ...projected.filter(node => preservedIds.has(node.id))],
    projected.filter(node => !preservedIds.has(node.id)), entry.sessionKey ? { mode: 'exact' } : undefined)
  const placedById = new Map(placed.map(node => [node.id, node]))
  const positioned = projected.map(node => placedById.get(node.id) ?? node)
  if (placeholder && positioned.some(node => node.id === item.node_id)) replaceCanvasPlacementId(placeholder.id, item.node_id)
  const anchorIndex = store.nodes.findIndex(node => node === placeholder || node.id === item.node_id)
  const insertionIndex = anchorIndex < 0 ? survivors.length : store.nodes.slice(0, anchorIndex)
    .filter(node => survivors.some(other => other.id === node.id)).length
  const nextNodes: Node[] = [...survivors.slice(0, insertionIndex), ...positioned, ...survivors.slice(insertionIndex)]
  return { nodes: nextNodes, edges: store.edges.filter(edge => !oldJobNodes.has(edge.source) && !oldJobNodes.has(edge.target)
    && !replacedIds.has(edge.source) && !replacedIds.has(edge.target)) }
}

// 同批有效节点全部合并后整理连线，防止尚未投影的对端被当成缺失节点清理。
function connectCards(before: CanvasSnapshot, result: CanvasSnapshot, replacedIds: Set<string>): CanvasSnapshot {
  const nextNodes = result.nodes
  const ids = new Set(nextNodes.filter(node => !isCanvasUploadPlaceholder(node)).map(node => node.id))
  // 查询结果可能保留已不存在的上传节点引用；按合并后的完整画布核对，不能让无展示边的悬空引用阻断保存和删除。
  // 只处理本次回写节点，不改其他节点；同批结果与已加载的对端保留原有连接字段。
  const connectedNodes = nextNodes.map(node => {
    if (!replacedIds.has(node.id)) return node
    const original = node.data.graphNode as GraphNode
    const connections = node.data.connections as GraphNode['connections']
    const incoming = connections.incoming.filter(ref => ids.has(ref.id))
    const outgoing = connections.outgoing.filter(ref => ids.has(ref.id))
    if (incoming.length === connections.incoming.length && outgoing.length === connections.outgoing.length) return node
    const cleaned = { ...connections, incoming, outgoing }
    return { ...node, data: { ...node.data, connections: cleaned, graphNode: { ...original, connections: cleaned } } }
  })
  const oldEdges = result.edges.filter(edge => ids.has(edge.source) && ids.has(edge.target))
  // 查询上游时也读取已有下游的 incoming；只重建本次涉及的边，保留其他边的句柄和展示属性。
  const edges = [...oldEdges, ...resultEdges(connectedNodes.filter(node => ids.has(node.id))
    .map(node => ({ ...(node.data.graphNode as GraphNode), connections: node.data.connections as GraphNode['connections'] })), ids)
    .filter(edge => replacedIds.has(edge.source) || replacedIds.has(edge.target))]
  const uniqueEdges = [...new Map(edges.map(edge => [edge.id, edge])).values()]
  const parents = new Set(nextNodes.flatMap(node => replacedIds.has(node.id) && node.parentId ? [node.parentId] : []))
  const fitted = autoFitGroupNodes(maintainCanvasNodeConnections(before.nodes, connectedNodes), parents, 'contain')
  return { nodes: syncCanvasNodeConnections(fitted, uniqueEdges), edges: uniqueEdges }
}

// 同批结果可能互为上游，合并有效边后只定位首次出现且没有预留位置的下游根卡。
function placeNewJobOutputs(before: CanvasSnapshot, result: CanvasSnapshot, applied: CanvasJobQueryResult<TrackedJob>[]) {
  const fixed = new Set(before.nodes.map(node => node.id))
  for (const { item, value } of applied) {
    // 主卡沿用用户移动后的占位或恢复坐标，即使此时才收到实际入线也不二次移动。
    if (value.entry.position || fixed.has(`canvas-job:${value.entry.jobId}`)) fixed.add(item.node_id)
  }
  const targets = new Set(result.edges.map(edge => edge.target))
  const incoming = result.nodes.filter(node => !node.parentId && !fixed.has(node.id) && targets.has(node.id))
  if (!incoming.length) return new Map<string, Node['position']>()
  const ids = new Set(incoming.map(node => node.id))
  const placed = placeConnectedCanvasNodes(result.nodes.filter(node => !ids.has(node.id)), incoming, result.edges)
  return new Map(placed.map(node => [node.id, node.position]))
}

// 每批任务结果直接进入画布保存队列，不等待写入才继续轮询。具体错误由保存入口统一提示。
function saveJobChanges(): void {
  void (window as Window & { silentSaveProject?: (source: 'job') => Promise<void> }).silentSaveProject?.('job')
    .catch(() => undefined)
}

// 逐项准备当前图和对应历史，有效项一次回写。新卡继承同一任务被移除的单个目标，避免完成时重复聚焦。
function applyCards(results: CanvasJobQueryResult<TrackedJob>[], errors: Map<TrackedJob, unknown>): void {
  const store = useRFStore.getState()
  let result: CanvasSnapshot = store
  let history = [...store.historyPast, ...store.historyFuture]
  const historyChanges = history.map(() => new Set<string>())
  const changed = new Set<string>()
  const applied: CanvasJobQueryResult<TrackedJob>[] = []
  for (const candidate of results) {
    const { item, value } = candidate
    if (!item.result_graph?.nodes?.length) continue
    try {
      const next = projectCard(item, value.entry, result)
      const ids = new Set(item.result_graph.nodes.map(node => node.id))
      const nextHistory = history.map(snapshot => snapshot.nodes.some(node => node.data.jobId === value.entry.jobId
        || (node.data.graphNode as GraphNode | undefined)?.status?.job_id === value.entry.jobId)
        ? projectCard(item, value.entry, snapshot, true) : snapshot)
      nextHistory.forEach((snapshot, index) => {
        if (snapshot !== history[index]) for (const id of ids) historyChanges[index].add(id)
      })
      result = next
      history = nextHistory
      for (const id of ids) changed.add(id)
      applied.push(candidate)
    } catch (error) { errors.set(value, error) }
  }
  if (!applied.length) return
  // 入线由目标 Job 提供；使用完整节点集合复用现有字段检查，错误不会归到被引用的其他 Job。
  for (const { item, value } of applied) {
    const ids = new Set(item.result_graph.nodes.map(node => node.id))
    try {
      checkCardConnections(result, ids)
      history.forEach((snapshot, index) => {
        const changedIds = new Set([...ids].filter(id => historyChanges[index].has(id)))
        if (changedIds.size) checkCardConnections(snapshot, changedIds)
      })
    } catch (error) { errors.set(value, error) }
  }
  if (applied.some(({ value }) => errors.has(value))) {
    // 尚未提交 Store，剔除坏项后重新投影，避免留下坏卡或指向坏卡的连接。
    applyCards(applied.filter(({ value }) => !errors.has(value)), errors)
    return
  }
  result = connectCards(store, result, changed)
  const positions = placeNewJobOutputs(store, result, applied)
  // 新增坐标只计算一次。同步历史时不消耗布局序号，也不覆盖快照中原有的卡片位置。
  const applyPositions = (snapshot: CanvasSnapshot, previous: CanvasSnapshot): CanvasSnapshot => {
    if (!positions.size) return snapshot
    const nodes = snapshot.nodes.map(node => {
      const position = positions.get(node.id)
      return position && !previous.nodes.some(old => old.id === node.id) ? { ...node, position } : node
    })
    return { ...snapshot, nodes }
  }
  result = applyPositions(result, store)
  history = history.map((snapshot, index) => {
    if (!historyChanges[index].size) return snapshot
    const previous = index < store.historyPast.length ? store.historyPast[index] : store.historyFuture[index - store.historyPast.length]
    return applyPositions(connectCards(previous, snapshot, historyChanges[index]), previous)
  })
  useRFStore.setState({ ...result, historyPast: history.slice(0, store.historyPast.length), historyFuture: history.slice(store.historyPast.length) })
  useUIStore.getState().setDirty(true)
  // 独立媒体任务的首次回执可能没有指定正式节点。占位转为生成中卡片后，终态还可能再次更换 ID。
  const before = new Set(store.nodes.map(node => node.id))
  const after = new Set(result.nodes.map(node => node.id))
  for (const { item, value } of applied) {
    const ids = new Set(item.result_graph.nodes.map(node => node.id))
    const added = result.nodes.filter(node => ids.has(node.id) && !before.has(node.id)).map(node => node.id)
    if (!added.length) continue
    const removed = store.nodes.filter(node => node.data.jobId === value.entry.jobId && !after.has(node.id))
    const replacedId = removed.length === 1 ? removed[0].id : undefined
    requestCanvasNodeFocus(added, replacedId ? { ...value.scope, replacedId } : value.scope)
  }
  saveJobChanges()
}

// 按本次目标节点的入线复用既有连线校验；只核对真实存在的对端，不补造连接字段。
function checkCardConnections(snapshot: CanvasSnapshot, ids: Set<string>): void {
  const available = new Set(snapshot.nodes.filter(node => !isCanvasUploadPlaceholder(node)).map(node => node.id))
  const targets = snapshot.nodes.filter(node => ids.has(node.id))
    .map(node => ({ ...(node.data.graphNode as GraphNode), connections: node.data.connections as GraphNode['connections'] }))
  collectCanvasConnections(snapshot.nodes, resultEdges(targets, available))
}

// 无完整卡片时同步该 Job 的展示状态到已有快照，不创建节点或新增历史。
function patchJobRuntime(entry: JournalEntry, patch: Record<string, unknown>): void {
  // 以运行态优先的任务身份匹配，避免原始节点中的旧 ID 覆盖后续任务或不相关历史。
  const update = (nodes: Node[]) => nodes.map(node => (node.data.jobId
    ?? (node.data.graphNode as GraphNode | undefined)?.status?.job_id) === entry.jobId
    ? { ...node, data: { ...node.data, ...patch } } : node)
  useRFStore.setState(state => ({ nodes: update(state.nodes),
    historyPast: state.historyPast.map(snapshot => ({ ...snapshot, nodes: update(snapshot.nodes) })),
    historyFuture: state.historyFuture.map(snapshot => ({ ...snapshot, nodes: update(snapshot.nodes) })),
  }))
}

// 仅暂停有真实轮次归属的 Chat Job；接口确认恢复后，失败提示不再拦截查询。
function isChatJobStopped(entry: JournalEntry): boolean {
  // 画布恢复可能先于聊天历史；历史补齐归属后，已有查询也必须看到相同取消屏障。
  const owner = entry.runId ? entry : readEntries(entry).find(record => record.jobId === entry.jobId)
  return Boolean(owner?.sessionKey && owner.runId && findBlockingChatCancellation(owner.sessionKey, owner.runId))
}

// 请求前后及 Store 变化时核对身份与取消屏障；本地只读不停止已提交任务的查询。
function isActiveJob({ entry, scopeKey }: TrackedJob): boolean {
  return useUIStore.getState().currentProject?.id === entry.canvasProjectId
    && useUIStore.getState().currentFlow.id === entry.canvasFlowId
    && journalKey(entry) === scopeKey
    && !isJobSuppressed(entry, entry.jobId)
    && !isChatJobStopped(entry)
    && (() => {
      const node = entry.nodeId && useRFStore.getState().nodes.find(node => node.id === entry.nodeId)
      if (entry.requireExistingNode && !node) return false
      const jobId = node && (node.data.jobId ?? (node.data.graphNode as GraphNode | undefined)?.status?.job_id)
      return !jobId || jobId === entry.jobId
    })()
    && (() => { const placeholder = useRFStore.getState().nodes.find(node => node.id === `canvas-job:${entry.jobId}`)
      return !placeholder || placeholder.data.jobId === entry.jobId })()
}

// 复用原媒体回执约束，错误只归属于当前 Job，不阻塞同批其他结果。
function checkJobItem(item: CanvasJobItem, entry: JournalEntry): void {
  if (entry.kind === 'image' || entry.kind === 'video') {
    const card = item.result_graph?.nodes?.[0]
    if (item.flow_id !== entry.canvasFlowId || item.kind !== entry.kind || (entry.nodeId && item.node_id !== entry.nodeId)
      || item.result_graph?.nodes?.length !== 1 || card?.id !== item.node_id || card.kind !== item.kind
      || card.status?.job_id !== entry.jobId || card.status.state !== item.state) throw new Error('媒体任务回执身份或卡片结构不一致')
    if (item.state === 'success' && !card.content?.results.some(result => result.id === card.content?.selected_result_id && result.media_type === item.kind)) throw new Error('媒体成功回执缺少选中结果')
  }
}

// 按 Job 更新查询状态和进度，保留已核对的固定节点身份，仅在画布结果变化时重新投影卡片。
function applyQueryResults(results: CanvasJobQueryResult<TrackedJob>[]): Map<TrackedJob, unknown> {
  const errors = new Map<TrackedJob, unknown>()
  const valid: CanvasJobQueryResult<TrackedJob>[] = []
  const fingerprints = new Map<TrackedJob, string>()
  for (const result of results) {
    if (!isActiveJob(result.value)) continue
    try {
      checkJobItem(result.item, result.value.entry)
      const { entry, scope } = result.value
      if (entry.queryError) {
        entry.queryError = undefined
        showLoading(entry, scope)
        remember(entry)
      }
      // 进度和更新时间仅属于任务查询，不能因百分比变化而覆盖画布编辑或触发保存。
      const { node_id, kind, state, error, result_graph } = result.item
      fingerprints.set(result.value, JSON.stringify([node_id, kind, state, error, result_graph]))
      valid.push(result)
    } catch (error) { errors.set(result.value, error) }
  }
  applyCards(valid.filter(({ value }) => fingerprints.get(value) !== value.fingerprint), errors)
  for (const { value, item } of valid) {
    if (errors.has(value) || !isActiveJob(value)) continue
    const { entry, key } = value
    try {
      if (!item.result_graph?.nodes?.length) {
        patchJobRuntime(entry, {
          status: item.state === 'generating' ? 'running' : item.state === 'failed' ? 'error' : item.state === 'cancelled' ? 'canceled' : item.state,
          jobSyncError: null, lastError: item.error ?? null,
        })
      }
      useCanvasJobStore.getState().upsert(key, { jobId: entry.jobId, kind: item.kind,
        ...(entry.requireExistingNode ? { nodeId: item.node_id } : {}),
        state: item.state, progress: item.state === 'generating' ? item.progress : undefined,
        error: item.error?.message, syncError: undefined })
      if (entry.retry) {
        entry.retry = { ...entry.retry, state: item.state }
        remember(entry)
      }
      value.fingerprint = fingerprints.get(value)!
    } catch (error) { errors.set(value, error) }
  }
  return errors
}

// 撤销旧轮询和单次补查；不取消后端任务，也不影响同批其他 Job。
function stopJobTracking(scope: CanvasJobScope, jobId: string): void {
  polling.get(journalKey(scope))?.remove(jobId)
  const key = canvasJobRecordKey(scope, jobId)
  singleQueries.get(key)?.abort()
  singleQueries.delete(key)
}

// 同步清理当前图和撤销、重做快照。只有接口明确返回 not_found 才能解除正式节点绑定。
function clearJobNodes(jobIds: Set<string>, reason: 'not_found' | 'cancelled'): void {
  // 以运行态绑定为准，原图中的旧 Job 不得覆盖节点后续受理的新任务。
  function clean({ nodes, edges }: CanvasSnapshot): CanvasSnapshot {
    const removed = new Set<string>()
    const retained = nodes.flatMap((node): Node[] => {
      const data = node.data
      const raw = data.graphNode as GraphNode | undefined
      const jobId = data.jobId ?? raw?.status?.job_id
      if (typeof jobId !== 'string' || !jobIds.has(jobId)) return [node]
      if (node.type === 'jobNode' && data[CANVAS_JOB_PLACEHOLDER] === true && node.id === `canvas-job:${jobId}`) {
        removed.add(node.id)
        return []
      }
      // 未完成的正式任务解除等待，否则停查后仍会阻止用户重新发送。终态及上传占位保持原样。
      if (reason === 'cancelled' || raw?.node_type !== 'task' || isCanvasUploadPlaceholder(node)
        || (data.status !== 'queued' && data.status !== 'running')) return [node]
      // 视频提交时可能同时带有运行态 taskId，保存则读取 videoTaskId，二者都不能留着失效身份。
      return [{ ...node, data: { ...data, status: 'idle', jobId: null, generationError: null,
        ...(raw.kind === 'video' ? { videoTaskId: null } : {}),
        ...(raw.kind !== 'video' || data.taskId === jobId ? { taskId: null } : {}),
        graphNode: { ...raw, status: { ...raw.status, state: 'idle', job_id: null } },
      } }]
    })
    return { nodes: retained, edges: removed.size
      ? edges.filter(edge => !removed.has(edge.source) && !removed.has(edge.target)) : edges }
  }
  useRFStore.setState(state => ({ ...clean(state), historyPast: state.historyPast.map(clean), historyFuture: state.historyFuture.map(clean) }))
}

// abort 确认后仅移除当前画布中原轮的展示占位。保留受理日志，刷新时仍由服务端核对真实终态。
export function clearCancelledChatPlaceholders(sessionKey: string, runId: string): void {
  const { currentProject, currentFlow } = useUIStore.getState()
  if (!currentProject?.id || !currentFlow.id || !runId) return
  const scope = { canvasProjectId: currentProject.id, canvasFlowId: currentFlow.id }
  const jobs = readEntries(scope).filter(entry => entry.canvasProjectId === scope.canvasProjectId
    && entry.canvasFlowId === scope.canvasFlowId && entry.sessionKey === sessionKey && entry.runId === runId)
  if (jobs.length) clearJobNodes(new Set(jobs.map(entry => entry.jobId)), 'cancelled')
}

// 仅由已核对画布和任务身份的 not_found 分支调用。先阻止回放，再清除本地记录，不发起画布删除或保存。
export function discardMissingCanvasJobs(scope: CanvasJobScope, jobIds: string[]): void {
  const missing = new Set(jobIds)
  const scopeKey = journalKey(scope)
  let persisted = true
  for (const jobId of missing) {
    if (!setJobSuppression(scope, jobId, 'not_found')) persisted = false
    stopJobTracking(scope, jobId)
  }
  const entries = readEntries(scope).filter(entry => !missing.has(entry.jobId))
  if (!writeChatStorage(scopeKey, entries) || !persisted) toast('任务清理状态未能保存，刷新后可能再次出现', 'warning')
  useCanvasJobStore.getState().remove(jobIds.map(jobId => canvasJobRecordKey(scope, jobId)))
  clearJobNodes(missing, 'not_found')
}

// 只补查一次完整结果，明确不存在时清理任务，普通缺项仍保留查询错误。
async function queryJobOnce(entry: JournalEntry, scope: CanvasJobScope): Promise<void> {
  const key = canvasJobRecordKey(scope, entry.jobId)
  const value: TrackedJob = { entry, scope, scopeKey: journalKey(scope), key, fingerprint: '' }
  const controller = new AbortController()
  singleQueries.get(key)?.abort()
  singleQueries.set(key, controller)
  // 离开后再返回同一画布也不能复用旧请求；在身份或目标失效的当下中止本次补查。
  const stopIfInactive = () => { if (!isActiveJob(value)) controller.abort() }
  const subscriptions = [useUIStore.subscribe(stopIfInactive), useAuth.subscribe(stopIfInactive), useRFStore.subscribe(stopIfInactive), subscribeChatCancellations(stopIfInactive)]
  try {
    const response = await queryCanvasJobs(scope.canvasFlowId!, [entry.jobId], controller.signal)
    if (controller.signal.aborted || !isActiveJob(value)) return
    const item = response.items.find(item => item.flow_id === scope.canvasFlowId && item.job_id === entry.jobId)
    if (!item && hasJobNotFound(response, scope.canvasFlowId!, entry.jobId)) return discardMissingCanvasJobs(scope, [entry.jobId])
    if (!item) throw new Error('Job 查询暂未返回目标任务')
    const errors = applyQueryResults([{ value, item }])
    if (errors.has(value)) throw errors.get(value)
  } catch (error) {
    if (!controller.signal.aborted && isActiveJob(value)) stopJobWithError(value, error)
  } finally {
    subscriptions.forEach(unsubscribe => unsubscribe())
    if (singleQueries.get(key) === controller) singleQueries.delete(key)
  }
}

// 绑定服务端确认的任务状态；同步已有历史中的同一尝试，保存时视频必须使用 videoTaskId。
function bindRetriedJob(entry: JournalEntry, recovering = false): boolean {
  const store = useRFStore.getState()
  const current = store.nodes.find(node => node.id === entry.nodeId)
  if (!current || !entry.retry) return false
  const bound = (current.data.jobId as string | undefined) ?? (current.data.graphNode as GraphNode).status.job_id
  const accepted = new Set([entry.jobId, entry.retry.previousJobId])
  if (recovering) {
    // 多次受理后保存可能仍停在最早的 A；沿同节点日志追溯 A→B→C，不把其他任务当成前驱。
    const entries = readEntries(entry)
    let previous = entry.retry.previousJobId
    while (true) {
      const ancestor = entries.find(value => value.nodeId === entry.nodeId && value.jobId === previous)?.retry?.previousJobId
      if (!ancestor || accepted.has(ancestor)) break
      accepted.add(ancestor)
      previous = ancestor
    }
  }
  if (!bound || !accepted.has(bound)) return false
  const state = entry.retry.state
  const status = state === 'generating' ? 'running' : state === 'failed' ? 'error' : state === 'cancelled' ? 'canceled' : state
  // 精简回执没有错误详情；清除上一尝试的错误，failed 的具体原因由一次查询补回。
  const patch = { jobId: entry.jobId, [entry.kind === 'video' ? 'videoTaskId' : 'taskId']: entry.jobId,
    status, generationError: null, jobSyncError: null, lastError: null }
  // 只有目标节点的原尝试和新尝试接收绑定，其他历史任务保持原样。
  const update = (nodes: Node[]) => nodes.map(node => {
    const jobId = node.data.jobId ?? (node.data.graphNode as GraphNode | undefined)?.status.job_id
    return node.id === entry.nodeId && (jobId === bound || jobId === entry.jobId) ? { ...node, data: { ...node.data, ...patch } } : node
  })
  useRFStore.setState({ nodes: update(store.nodes), historyPast: store.historyPast.map(snapshot => ({ ...snapshot, nodes: update(snapshot.nodes) })),
    historyFuture: store.historyFuture.map(snapshot => ({ ...snapshot, nodes: update(snapshot.nodes) })) })
  useUIStore.getState().setDirty(true)
  return true
}

// 接收显式重试或冲突刷新确认的任务；先替换绑定，再复用查询投影，后台受理记录可跨画布恢复。
export async function reconcileRetriedCanvasJob(input: {
  nodeId: string; kind: string; previousJobId: string; jobId: string; state: CanvasJobState; item?: CanvasJobItem
}, scope: CanvasJobScope): Promise<void> {
  // 同 ID 续查保留原来的前驱；否则 B→B 会断开未保存的 A→B 恢复链。
  const previous = readEntries(scope).find(value => value.jobId === input.jobId && value.nodeId === input.nodeId)
  const previousJobId = input.previousJobId === input.jobId && previous?.retry ? previous.retry.previousJobId : input.previousJobId
  const entry: JournalEntry = { canvasProjectId: scope.canvasProjectId, canvasFlowId: scope.canvasFlowId,
    nodeId: input.nodeId, kind: input.kind, jobId: input.jobId,
    requireExistingNode: true, retry: { previousJobId, state: input.state } }
  const active = useUIStore.getState().currentProject?.id === scope.canvasProjectId && useUIStore.getState().currentFlow.id === scope.canvasFlowId
  if (isJobSuppressed(scope, input.previousJobId) || isJobSuppressed(scope, input.jobId)) return
  if (active && !bindRetriedJob(entry)) return
  stopJobTracking(scope, input.previousJobId)
  if (input.jobId !== input.previousJobId) stopJobTracking(scope, input.jobId)
  // 仅显式响应允许清除停止标记；移到末尾，使刷新始终优先恢复本节点最新尝试。
  const entries = readEntries(scope).filter(value => value.jobId !== entry.jobId)
  if (!writeChatStorage(journalKey(scope), [...entries, entry])) toast('任务身份暂未保存，刷新后可能无法恢复', 'warning')
  const key = canvasJobRecordKey(scope, input.jobId)
  useCanvasJobStore.getState().upsert(key, { jobId: input.jobId, kind: input.kind, state: input.state, error: undefined, syncError: undefined })
  if (!active) return
  if (input.item) {
    const value: TrackedJob = { entry, scope, scopeKey: journalKey(scope), key, fingerprint: '' }
    const errors = applyQueryResults([{ value, item: input.item }])
    if (errors.has(value)) { stopJobWithError(value, errors.get(value)); return }
  }
  if (input.state === 'queued' || input.state === 'generating') void trackCanvasJob(entry, scope)
  else if (input.state === 'failed' && !input.item) await queryJobOnce(entry, scope)
  // 非成功回执也要保存真实状态与新绑定；完整结果回写由原保存队列负责。
  if (!input.item && useUIStore.getState().currentProject?.id === scope.canvasProjectId && useUIStore.getState().currentFlow.id === scope.canvasFlowId) {
    saveJobChanges()
  }
}

// 同步失败只保存浏览器停止原因。旧版错误补查前未展示占位，此时按本次实际异常展示。
function stopJobWithError({ entry, key, scope }: TrackedJob, error: unknown): void {
  const detail = generationErrorDetail(error, 'query')
  if (entry.queryError) showLoading(entry, scope)
  remember({ ...entry, queryError: detail })
  useCanvasJobStore.getState().upsert(key, { jobId: entry.jobId, syncError: detail.message })
  patchJobRuntime(entry, { generationError: detail })
}

// 同画布共用查询队列，明确不存在的任务批量清理，其他任务独立回写或记录错误。
function getPolling(scope: CanvasJobScope) {
  const scopeKey = journalKey(scope)
  const existing = polling.get(scopeKey)
  if (existing) return existing
  const subscriptions: Array<() => void> = []
  const scheduler = createCanvasJobPolling<TrackedJob>({ flowId: scope.canvasFlowId!, active: isActiveJob,
    apply: applyQueryResults, error: stopJobWithError, notFound: jobIds => discardMissingCanvasJobs(scope, jobIds),
    idle: () => {
      if (polling.get(scopeKey) === scheduler) polling.delete(scopeKey)
      subscriptions.forEach(unsubscribe => unsubscribe())
    },
  })
  polling.set(scopeKey, scheduler)
  // 布局拖动、输入编辑和 dirty 变化不影响查询身份，避免每次画布重绘都扫描全部任务。
  subscriptions.push(subscribeChatCancellations(() => scheduler.prune()), useUIStore.subscribe((state, previous) => {
    if (state.currentProject?.id !== previous.currentProject?.id || state.currentFlow.id !== previous.currentFlow.id) scheduler.prune()
  }), useAuth.subscribe((state, previous) => {
    if (state.user?.id !== previous.user?.id || state.user?.tenant_id !== previous.user?.tenant_id) scheduler.prune()
  }), useRFStore.subscribe((state, previous) => {
    if (state.nodes.length !== previous.nodes.length || state.nodes.some((node, index) => {
      const old = previous.nodes[index]
      return node.id !== old.id || (node.data.jobId ?? (node.data.graphNode as GraphNode | undefined)?.status?.job_id)
        !== (old.data.jobId ?? (old.data.graphNode as GraphNode | undefined)?.status?.job_id)
    })) scheduler.prune()
  }))
  return scheduler
}

// 每次接收回执只确定一次聚焦身份。批量回执在同步占位完成后发出通知，不等待查询或生成结束。
export function trackCanvasJob(receipt: CanvasJobReceipt | readonly CanvasJobReceipt[], scope: CanvasJobScope): Promise<void> {
  const batchScope = { ...scope, focusBatch: resolveCanvasFocusBatch(scope) }
  if ('jobId' in receipt) return trackSingleCanvasJob(receipt, batchScope)
  const finishFocusBatch = beginCanvasNodeFocusBatch(batchScope)
  try { return Promise.all(receipt.map(item => trackSingleCanvasJob(item, batchScope))).then(() => undefined) }
  finally { finishFocusBatch() }
}

// 单条回执独立核对节点归属和取消状态，创建占位并按画布合并查询，恢复记录不抢占镜头。
function trackSingleCanvasJob(receipt: CanvasJobReceipt, scope: CanvasJobScope): Promise<void> {
  if (!scope.canvasProjectId || !scope.canvasFlowId || !receipt.jobId || isJobSuppressed(scope, receipt.jobId)) return Promise.resolve()
  // 旧尝试不能把同一正式节点的新 Job 绑定回去；未知或不存在的正式节点等待来源恢复。
  if (receipt.requireExistingNode && useUIStore.getState().currentProject?.id === scope.canvasProjectId
    && useUIStore.getState().currentFlow.id === scope.canvasFlowId) {
    const node = useRFStore.getState().nodes.find(node => node.id === receipt.nodeId)
    const bound = node && (node.data.jobId ?? (node.data.graphNode as GraphNode | undefined)?.status.job_id)
    if (!node || (bound && bound !== receipt.jobId)) return Promise.resolve()
  }
  // 轮次只进入浏览器日志，不进入 Job HTTP 或画布节点；无归属的入口保留已知归属。
  const recorded = readEntries(scope).find(item => item.jobId === receipt.jobId)
  const entry: JournalEntry = { canvasProjectId: scope.canvasProjectId, canvasFlowId: scope.canvasFlowId,
    sessionKey: recorded?.sessionKey ?? scope.sessionKey, runId: recorded?.runId ?? scope.runId,
    toolCallId: scope.toolCallId, ...receipt, position: recorded?.position }
  if (isChatJobStopped(entry)) { remember(entry); stopJobTracking(scope, receipt.jobId); return Promise.resolve() }
  const key = canvasJobRecordKey(scope, receipt.jobId)
  const previous = useCanvasJobStore.getState().records[key]
  if (readEntries(scope).some(item => item.jobId === receipt.jobId && item.queryError)
    || previous?.syncError || ['success', 'failed', 'cancelled'].includes(previous?.state ?? '')) return Promise.resolve()
  useCanvasJobStore.getState().upsert(key, { jobId: receipt.jobId, kind: receipt.kind ?? previous?.kind,
    toolCallId: receipt.toolCallId ?? scope.toolCallId ?? previous?.toolCallId, state: previous?.state ?? 'queued' })
  if (useUIStore.getState().currentProject?.id !== scope.canvasProjectId || useUIStore.getState().currentFlow.id !== scope.canvasFlowId) { remember(entry); return Promise.resolve() }
  const operationScope = { ...scope, interactionVersion: scope.interactionVersion ?? captureCanvasInteraction() }
  const addedId = showLoading(entry, operationScope)
  remember(entry)
  // 续接时只有首次提交且无历史日志的新占位参与聚焦。落图仍沿用原来源，避免改变撤销历史。
  if (addedId && !recorded && scope.focusJobIds?.has(receipt.jobId)) operationScope.origin = 'create'
  if (addedId) requestCanvasNodeFocus([addedId], operationScope)
  return getPolling(scope).add(entry.jobId, { entry, scope: operationScope, scopeKey: journalKey(scope), key, fingerprint: '' })
}

// 每个节点只恢复最新日志；取消和明确不存在的任务不恢复查询，原图仍在等待的失效任务解除绑定。
export function resumeCanvasJobs(projectId: string, flowId: string): void {
  const ui = useUIStore.getState()
  if (ui.viewOnly || ui.currentProject?.id !== projectId || ui.currentFlow.id !== flowId) return
  const scope: CanvasJobScope = { canvasProjectId: projectId, canvasFlowId: flowId, origin: 'restore' }
  const resumedNodes = new Set<string>()
  for (const entry of readEntries(scope).reverse()) {
    if (isJobSuppressed(entry, entry.jobId)) continue
    if (entry.nodeId && resumedNodes.has(entry.nodeId)) continue
    if (entry.nodeId) resumedNodes.add(entry.nodeId)
    if (isChatJobStopped(entry)) continue
    const existing = useRFStore.getState().nodes.find(node => node.id === entry.nodeId)
    const jobId = existing?.data.jobId ?? (existing?.data.graphNode as GraphNode | undefined)?.status?.job_id
    if (entry.retry) {
      if (jobId === entry.jobId && existing && ['success', 'error', 'canceled'].includes(String(existing.data.status)) && !entry.queryError) continue
      if (!bindRetriedJob(entry, true)) continue
      if (entry.queryError) {
        patchJobRuntime(entry, { generationError: entry.queryError })
        continue
      }
      const key = canvasJobRecordKey(scope, entry.jobId)
      useCanvasJobStore.getState().upsert(key, { jobId: entry.jobId, state: entry.retry.state, syncError: undefined })
      // 离开画布时仅记录身份与状态，返回后对终态补查一次完整结果，不再请求重试。
      if (entry.retry.state === 'success' || entry.retry.state === 'failed') void queryJobOnce(entry, scope)
      else if (entry.retry.state !== 'cancelled') void trackCanvasJob(entry, { ...entry, origin: 'restore' })
      continue
    }
    if (jobId === entry.jobId && existing && ['success', 'error', 'canceled'].includes(String(existing.data.status))) continue
    // 旧版占位日志仅保留了前端文案，不能据此删除。复用批量查询，等服务端确认后再决定是否落图。
    if (entry.queryError?.phase === 'query' && entry.queryError.message === 'Job 查询未找到目标任务'
      && entry.queryError.code === undefined && !entry.requireExistingNode) {
      const scopeKey = journalKey(scope)
      const key = canvasJobRecordKey(scope, entry.jobId)
      void getPolling(scope).add(entry.jobId, { entry, scope, scopeKey, key, fingerprint: '' })
      continue
    }
    if (entry.queryError) {
      showLoading(entry, scope)
      patchJobRuntime(entry, { generationError: entry.queryError })
      continue
    }
    void trackCanvasJob(entry, { ...entry, origin: 'restore' })
  }
  const missing = new Set<string>()
  for (const node of useRFStore.getState().nodes) {
    const jobId = node.data.jobId ?? (node.data.graphNode as GraphNode | undefined)?.status?.job_id
    if (typeof jobId === 'string' && jobId && ['queued', 'running'].includes(String(node.data.status))
      && !readEntries(scope).some(entry => entry.jobId === jobId)) {
      if (isJobNotFound(scope, jobId)) missing.add(jobId)
      else void trackCanvasJob({ jobId, nodeId: node.id, kind: String(node.data.kind ?? '') }, scope)
    }
  }
  if (missing.size) clearJobNodes(missing, 'not_found')
}
