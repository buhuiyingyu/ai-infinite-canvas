// 将有效生成清单落为正式节点。首次落图的聚焦批次只保存在当前画布内存中，恢复日志仍负责去重和编辑保护。
import type { Node } from '@xyflow/react'
import { fingerprint } from './checklistFingerprint'
import { assertMediaInputIds } from '../canvasReferenceId'
import type { MuseGenerationChecklist, MuseChecklistItem, MusePart } from '@/api/museChatProtocol'
import { useRFStore } from '@/stores/canvasStore'
import { useUIStore } from '@/stores/uiStore'
import { getCachedCanvasGraph, projectPersistedCanvas } from '@/lib/flows/flowGraphAdapter'
import { contentChanged } from '@/lib/flows/cardBundleSave'
import { useCanvasModelCatalogStore } from '@/stores/canvasModelCatalogStore'
import { graphNodeToRuntimeData, type GraphNode } from '../graphDocument'
import { getTaskNodeSchema } from '../nodes/taskNodeSchema'
import { getStaticTaskHandles } from '../nodes/taskNodeHelpers'
import { chatStorageKey, readChatStorage, writeChatStorage } from './chatStorage'
import { checklistNodeJobId, hasChecklistNodeJob, isChecklistActionable, isChecklistNodeSelectable, type ChecklistNodeEntry } from './chatChecklistState'
import { placeConnectedCanvasNodes, type CanvasPlacement } from '../canvasPlacement'
import { beginCanvasNodeFocusBatch, requestCanvasNodeFocus, resolveCanvasFocusBatch, type CanvasNodeInsertion } from '../canvasNodeFocus'
import { canvasCenter } from '../canvasViewport'
type Journal = { nodes: Record<string, ChecklistNodeEntry>; versions: Record<string, number> }

// 日志中的 pending 可能来自上次访问。仅当前画布收过实时清单时，才保留延迟展示的原批次。
const waitingFocus = new Map<string, { version: number; batches: Map<string, object> }>()
let stopWatching: (() => void) | undefined

// 按实时到达的正式节点保留首次批次，避免同版本中仅有历史日志的其他项被一起聚焦。
function rememberChecklistFocus(key: string, version: number, nodeId: string, batch: object): void {
  const waiting = waitingFocus.get(key) ?? { version, batches: new Map<string, object>() }
  if (!waiting.batches.has(nodeId)) waiting.batches.set(nodeId, batch)
  waitingFocus.set(key, waiting)
  // 只跟踪当前访问，切图或进入只读后不能把恢复当成实时补位。
  stopWatching ??= useUIStore.subscribe((state, previous) => {
    if (!state.viewOnly && state.currentProject?.id === previous.currentProject?.id && state.currentFlow.id === previous.currentFlow.id) return
    waitingFocus.clear()
    stopWatching?.()
    stopWatching = undefined
  })
}

// 每项入线由统一布局优先处理；无入线时只用明确操作来源或发送中心，不借用同轮其他项的引用。
function checklistPlacement(card: MuseGenerationChecklist, context: CanvasNodeInsertion): CanvasPlacement {
  return { sourceIds: context.batch?.sourceId ? [context.batch.sourceId] : undefined,
    anchor: context.placement?.anchor ?? context.batch?.anchor ?? canvasCenter({ w: 0, h: 0 }),
    // 刷新后只从本清单已落图的无入线项找回位置，不能把画布上的其他独立节点算进来。
    sequenceIds: card.items.flatMap(item => item.node_id && !item.media_inputs.length ? [item.node_id] : []),
    sequenceKey: JSON.stringify(['checklist', context.canvasProjectId, context.canvasFlowId, card.checklist_id]) }
}
// 缺失日志允许首次落位，损坏或不可读不能被误认成从未创建。
function readJournal(key: string): Journal {
  const value = readChatStorage(key)
  if (value === null) return { nodes: {}, versions: {} }
  if (!value || typeof value !== 'object' || !('nodes' in value)) throw new Error('清单节点恢复记录不可读取，请刷新后核对画布')
  return { ...(value as Journal), versions: (value as Journal).versions ?? {} }
}
// 使用当前模板提供结构，清单明确提供本次输入和正式 ID；不把模板模型占位带入生成。
export function buildChecklistNode(item: MuseChecklistItem): Record<string, unknown> {
  assertMediaInputIds(item.media_inputs)
  if (!item.node_id || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(item.node_id) || !item.model) throw new Error('生成清单缺少正式节点或模型身份')
  const templates = useCanvasModelCatalogStore.getState().templates
  if (!templates) throw new Error('画布节点模板尚未就绪')
  const template = structuredClone(templates.templates[item.node_type].nodes[0])
  const node = { ...template, id: item.node_id, node_type: 'task', kind: item.node_type, source: 'generate',
    group_id: null, name: item.name, status: { state: 'idle', job_id: null, error: null },
    connections: { incoming: [], outgoing: [] }, content: { selected_result_id: null, results: [] },
    inputs: { prompt: item.prompt, model: { id: item.model.id }, parameters: structuredClone(item.params),
      ...(item.node_type === 'video' ? { capability: item.capability } : {}),
      media_inputs: structuredClone(item.media_inputs), skill_refs: structuredClone(item.skill_refs) },
  } as GraphNode
  return { ...graphNodeToRuntimeData(node), autoLabel: false }
}
// 按本轮共用的聚焦批次报告实际落图的节点，延迟首次补位与历史恢复共用落图流程，只有前者申请聚焦。
export function syncGenerationChecklists(parts: MusePart[], context: CanvasNodeInsertion): void {
  const scope = { ...context, showAll: true, focusBatch: resolveCanvasFocusBatch(context) }
  const finishFocusBatch = beginCanvasNodeFocusBatch(scope)
  const delayed = new Map<object, string[]>()
  try { applyGenerationChecklists(parts, scope, delayed) }
  finally {
    finishFocusBatch()
    for (const [focusBatch, ids] of delayed) requestCanvasNodeFocus(ids, { ...scope, origin: 'create', focusBatch })
    if (!waitingFocus.size) {
      stopWatching?.()
      stopWatching = undefined
    }
  }
}

// 实时清单先记录待落位项，配置就绪后按清单复用布局上下文，只聚焦本次访问实际补建的目标。
function applyGenerationChecklists(parts: MusePart[], context: CanvasNodeInsertion & { focusBatch: object }, delayed: Map<object, string[]>): void {
  const ui = useUIStore.getState()
  if (ui.viewOnly || context.canvasProjectId !== ui.currentProject?.id || context.canvasFlowId !== ui.currentFlow.id) return
  const catalog = useCanvasModelCatalogStore.getState()
  const ready = !ui.pendingInitialView && catalog.templates && catalog.config && catalog.response
  const key = chatStorageKey('checklist-nodes', context.canvasProjectId!, context.canvasFlowId!)
  const journal = readJournal(key)
  let changed = false
  const cards = parts.filter((part): part is MuseGenerationChecklist => part.type === 'card.generation_checklist')
  for (const card of cards) {
    if (cards.some(other => other.checklist_id === card.checklist_id && other.version > card.version)
      || (journal.versions[card.checklist_id] ?? 0) > card.version) continue
    journal.versions[card.checklist_id] = card.version
    // 用持久化日志的账号、画布作用域和正式清单身份匹配，不依赖消息对象引用。
    const focusKey = JSON.stringify([key, card.checklist_id])
    const actionable = isChecklistActionable(card)
    if (!actionable || waitingFocus.get(focusKey)?.version !== card.version) waitingFocus.delete(focusKey)
    if (card.status === 'cancelled') {
      if (ui.pendingInitialView) continue
      for (const item of card.items) {
        const store = useRFStore.getState(), node = store.nodes.find(node => node.id === item.node_id)
        const entry = item.node_id ? journal.nodes[item.node_id] : undefined
        const graph = node?.data.graphNode as GraphNode | undefined
        // 未核实受理同样需要保留；取消清理只处理无回执且原样的空卡。
        if (node && entry?.checklistId === card.checklist_id && !entry.protected && !entry.deleted && !card.outputs?.some(output => output.task_item_id === item.task_item_id)
          && !node.data.jobId && !node.data.taskId && !node.data.videoTaskId && !graph?.status.job_id
          && graph?.content.results.length === 0 && entry.fingerprint === fingerprint(node, store.edges)) {
          store.deleteNode(node.id); changed = true
        }
      }
      continue
    }
    if (!actionable) continue
    // 写入落位日志前校验整张清单，避免后续项缺失来源 ID 时留下已创建的前半批。
    for (const item of card.items) assertMediaInputIds(item.media_inputs)
    let placement: CanvasPlacement | undefined
    for (const item of card.items) {
      const store = useRFStore.getState()
      if (!item.node_id || !item.model) throw new Error('待确认清单缺少正式节点或模型身份')
      const existing = store.nodes.find(node => node.id === item.node_id)
      const entry = journal.nodes[item.node_id]
      if (existing || entry && !entry.pending) continue
      // 冷启动缺少落位日志时不能证明该节点从未创建，避免跨窗口或清理存储后复活已删节点。
      if (!entry && context.origin === 'restore') continue
      journal.nodes[item.node_id] = entry ?? { checklistId: card.checklist_id, version: card.version, fingerprint: '', pending: true }
      if (!writeChatStorage(key, journal)) throw new Error('无法保存清单落位记录，请检查浏览器存储后重试')
      // 先保留实时来源证据，初始画布加载及三份配置到齐后由恢复 Hook 补位。
      if (!ready) {
        if (context.origin !== 'restore') rememberChecklistFocus(focusKey, card.version, item.node_id, context.focusBatch)
        continue
      }
      // 先核对所有上游，避免先建卡后因缺源留下半张任务。
      const sources = item.media_inputs.map(ref => {
        const source = store.nodes.find(node => node.id === ref.id)
        if (!source) throw new Error('生成清单引用的画布素材不存在，请核对当前画布')
        return source
      })
      if (new Set(sources.map(node => node.id)).size !== sources.length) throw new Error('生成清单存在重复素材连线')
      const data = buildChecklistNode(item)
      const connections = sources.map(source => ({ source: source.id, target: item.node_id!,
        sourceHandle: getStaticTaskHandles(getTaskNodeSchema(source.data.kind as string).handles).sources[0]?.id ?? null,
        targetHandle: getStaticTaskHandles(getTaskNodeSchema(item.node_type).handles).targets[0]?.id ?? null }))
      const runtime: Node = { id: item.node_id, type: 'taskNode', position: { x: 0, y: 0 }, data }
      // 复用原子导入入口校验缺源、重复、成环和连接配置，失败时不留下孤立空卡。
      placement ??= checklistPlacement(card, context)
      const placed = placeConnectedCanvasNodes(store.nodes, [runtime], connections, placement)
      store.appendImportedNodes(placed, connections, { ...context, placement: { mode: 'exact' } })
      // 保留 restore 的布局和选区语义，实际入图成功后单独补发实时清单的查看全部通知。
      const batch = context.origin === 'restore' && entry?.pending && waitingFocus.get(focusKey)?.batches.get(item.node_id)
      if (batch) {
        const ids = delayed.get(batch) ?? []
        ids.push(item.node_id)
        delayed.set(batch, ids)
      }
      const after = useRFStore.getState(), node = after.nodes.find(node => node.id === item.node_id)!
      journal.nodes[item.node_id] = { checklistId: card.checklist_id, version: card.version, fingerprint: fingerprint(node, after.edges) }
      changed = true
      if (!writeChatStorage(key, journal)) throw new Error('清单已落位，但恢复记录保存失败，请保留当前页面')
    }
    if (ready) waitingFocus.delete(focusKey)
  }
  if (!writeChatStorage(key, journal)) throw new Error('清单恢复记录保存失败')
  if (changed) ui.setDirty(true)
}

// 仅允许提交当前画布已确认保存的任务和引用，避免本地补回或失败后重试时误把展示节点当作保存成功。
export function assertChecklistSaved(card: MuseGenerationChecklist, selected: string[], scope: { canvasProjectId: string; canvasFlowId: string }): void {
  const ui = useUIStore.getState()
  if (ui.viewOnly || ui.pendingInitialView || ui.currentProject?.id !== scope.canvasProjectId || ui.currentFlow.id !== scope.canvasFlowId) {
    throw new Error('画布已切换或不可编辑，请重新核对清单')
  }
  // 复用保存队列确认版本后的服务端快照，不用额外查询覆盖正在编辑的画布。
  const graph = getCachedCanvasGraph(scope.canvasFlowId)
  const { nodes, edges } = useRFStore.getState()
  // 已隔离的草稿仍需离开保护。普通未保存状态继续拦截，不能因等待过保存就假定成功。
  if (!graph || (ui.isDirty && !nodes.some(node => node.data.saveUnavailable || node.data.rejectedDeletedId))) {
    throw new Error('画布尚未保存完成，请稍后重新确认')
  }
  const live = new Map(nodes.map(node => [node.id, node]))
  // 仅隔离分支需要额外构图。版本回写不会标记保存期间的新输入，必须再比较实际将被保存的内容。
  const desired = ui.isDirty ? new Map(projectPersistedCanvas({
    projectId: scope.canvasProjectId, flowId: scope.canvasFlowId, name: ui.currentFlow.name || '未命名', nodes, edges,
  }).nodes.map(node => [node.id, node])) : undefined
  const saved = new Map(graph.nodes.map(node => [node.id, node]))
  // 保存回执只更新本地版本，回读可能已包含别处提交的更新，不能直接替用户确认这些新内容。
  const confirmedNode = (id: string) => {
    const node = saved.get(id)
    const current = live.get(id)
    if (current?.data.saveUnavailable || current?.data.rejectedDeletedId) {
      throw new Error('生成节点或引用素材不可用，请核对画布和访问权限')
    }
    const local = desired?.get(id)
    if (desired && (!local || !node || contentChanged(local, node))) return undefined
    return node && current && node.kind === current.data.kind && typeof node.version === 'number'
      && Number.isSafeInteger(node.version) && node.version >= 0 && current.data.version === node.version ? node : undefined
  }
  for (const id of selected) {
    const item = card.items.find(value => value.task_item_id === id)
    const node = item?.node_id && confirmedNode(item.node_id)
    if (!node || node.node_type !== 'task' || node.kind !== item.node_type) throw new Error('清单节点尚未保存或版本不一致，请核对画布后重新确认')
    if (node.status.job_id) throw new Error('清单节点已有生成任务，请核对最新清单')
    const refs = node.inputs.media_inputs ?? []
    assertMediaInputIds(refs)
    assertMediaInputIds(item.media_inputs)
    if (!Array.isArray(refs) || refs.some(ref => !confirmedNode(ref?.id)) || node.connections.incoming.some(ref => !confirmedNode(ref.id))
      || item.media_inputs.some(ref => !confirmedNode(ref.id))) {
      throw new Error('清单引用的素材节点尚未保存，请核对画布后重新确认')
    }
  }
}

// 仅补齐首次落位中的新项，已被删除或来源不明的节点不能复用原身份。
export function restoreSelectedChecklistNodes(card: MuseGenerationChecklist, selected: string[], context: CanvasNodeInsertion): void {
  const ui = useUIStore.getState(), catalog = useCanvasModelCatalogStore.getState(), store = useRFStore.getState()
  if (ui.viewOnly || ui.pendingInitialView || ui.currentProject?.id !== context.canvasProjectId || ui.currentFlow.id !== context.canvasFlowId) throw new Error('当前画布尚不可操作')
  const key = chatStorageKey('checklist-nodes', context.canvasProjectId!, context.canvasFlowId!), journal = readJournal(key)
  if (!isChecklistActionable(card) || (journal.versions[card.checklist_id] ?? 0) > card.version) throw new Error('清单版本已失效')
  const items = selected.map(id => card.items.find(item => item.task_item_id === id))
  if (!items.length || items.length > 100 || new Set(selected).size !== selected.length || items.some(item => !item || !isChecklistNodeSelectable(item, card))) throw new Error('清单选择已变化，请重新核对')
  const missing = items.filter((item): item is MuseChecklistItem => Boolean(item && !store.nodes.some(node => node.id === item.node_id)))
  if (!missing.length) return
  // 加载中或缓存暂不可用也可能显示为等待，只有本版本日志才能证明是首次落位。
  for (const item of missing) {
    const entry = journal.nodes[item.node_id!]
    if (!entry?.pending || entry.checklistId !== card.checklist_id || entry.version !== card.version) {
      throw new Error('清单节点状态尚未确认，请核对画布后重试')
    }
  }
  if (!catalog.templates || !catalog.config || !catalog.response) throw new Error('画布配置尚未就绪，请稍后确认')
  const nodes: Node[] = missing.map(item => ({ id: item.node_id!, type: 'taskNode', position: { x: 0, y: 0 }, data: buildChecklistNode(item) }))
  const all = [...store.nodes, ...nodes]
  const connections = missing.flatMap(item => {
    if (new Set(item.media_inputs.map(ref => ref.id)).size !== item.media_inputs.length) throw new Error('生成清单存在重复素材连线')
    return item.media_inputs.map(ref => {
      const source = all.find(node => node.id === ref.id)
      if (!source) throw new Error('生成清单引用的画布素材不存在，请核对当前画布')
      return { source: source.id, target: item.node_id!,
        sourceHandle: getStaticTaskHandles(getTaskNodeSchema(source.data.kind as string).handles).sources[0]?.id ?? null,
        targetHandle: getStaticTaskHandles(getTaskNodeSchema(item.node_type).handles).targets[0]?.id ?? null }
    })
  })
  // 先核对上游和环路，待落位的新项整批导入，历史回放仍遵守删除保护。
  if (!writeChatStorage(key, journal)) throw new Error('无法保存清单恢复记录')
  const placed = placeConnectedCanvasNodes(store.nodes, nodes, connections, checklistPlacement(card, context))
  store.appendImportedNodes(placed, connections, { ...context, origin: 'create', showAll: true, placement: { mode: 'exact' } })
  const after = useRFStore.getState()
  for (const item of missing) journal.nodes[item.node_id!] = { checklistId: card.checklist_id, version: card.version, restored: true,
    fingerprint: fingerprint(after.nodes.find(node => node.id === item.node_id)!, after.edges) }
  journal.versions[card.checklist_id] = card.version
  ui.setDirty(true)
  if (!writeChatStorage(key, journal)) throw new Error('节点已补回，但恢复记录保存失败，请保留当前页面')
}

// 首次执行时为待确认项保留原 Job，后续删除、重试和整卡取消都不替换这次受理。
export function observeChecklistNodes(projectId: string, flowId: string, pending: MuseGenerationChecklist[] = []): void {
  const key = chatStorageKey('checklist-nodes', projectId, flowId)
  if (readChatStorage(key) === null) return
  const journal = readJournal(key), store = useRFStore.getState()
  let changed = false
  for (const [id, entry] of Object.entries(journal.nodes)) {
    if (!entry.executed) {
      const bound = [...store.nodes, ...store.historyPast.flatMap(graph => graph.nodes)].find(node => node.id === id && hasChecklistNodeJob(node))
      if (bound) {
        entry.executed = true; changed = true
        const card = pending.find(card => card.checklist_id === entry.checklistId && card.version === entry.version)
        if (card?.items.some(item => item.node_id === id && item.node_type === bound.data.kind)) {
          entry.independentJobId = checklistNodeJobId(bound)
        }
      }
    }
    if (entry.pending) continue
    const node = store.nodes.find(node => node.id === id)
    // 刷新后本地落过图但服务端没有记录，可能是首次整批保存失败。缺少本页移除证据时保留未知状态。
    if (!node && !getCachedCanvasGraph(flowId)?.nodes.some(value => value.id === id)) continue
    // 编辑保护与删除独立，先修改过提示词的节点也要记录后续删除。
    if (entry.protected && (node || entry.deleted)) continue
    if (!node || entry.fingerprint !== fingerprint(node, store.edges) || node.data.jobId || node.data.taskId || node.data.videoTaskId) {
      entry.protected = true; entry.deleted = !node; changed = true
    }
  }
  if (changed && !writeChatStorage(key, journal)) throw new Error('无法记录清单节点修改状态')
}
