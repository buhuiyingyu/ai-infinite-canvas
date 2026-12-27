// 分别处理明确删除和远端不可用的节点。只在对应画布中隔离失效写入，保留本地编辑。
import { fetchServerFlow, type CardBundle } from '@/api/flows'
import { toast } from '@/components/toast'
import { useRFStore } from '@/stores/canvasStore'
import { useUIStore } from '@/stores/uiStore'
import { removeGraphNode, type CanvasGraph } from '@/page/canvaspage/graphDocument'
import { fingerprint } from '@/page/canvaspage/chat/checklistFingerprint'
import { chatStorageKey, readChatStorage } from '@/page/canvaspage/chat/chatStorage'
import type { ChecklistNodeEntry } from '@/page/canvaspage/chat/chatChecklistState'
import { getCachedCanvasGraph } from './flowGraphAdapter'
import { commitServerFlowGraph, getCachedServerFlow } from './flowService'

// 已明确删除的身份也要挡住拒绝前已冻结、尚未开始保存的快照。
const rejected = new Map<string, Set<string>>()
// 从已读基线消失不代表被删除。禁止旧快照把这些节点当作新增卡写回。
const unavailable = new Map<string, Set<string>>()

// 仅隔离同一画布先前已确认、现已不可见的普通任务。权限变化时也保留原卡和用户编辑。
export function noteUnavailableNodes(flowId: string, previous: CanvasGraph, current: CanvasGraph, projectId?: string): void {
  const visible = new Set(current.nodes.map(node => node.id))
  const missing = previous.nodes.filter(node => node.node_type === 'task' && !node.group_id && !visible.has(node.id))
  if (!missing.length) return
  const ids = unavailable.get(flowId) ?? new Set<string>()
  unavailable.set(flowId, ids)
  const ui = useUIStore.getState()
  const active = ui.currentFlow.id === flowId && projectId && projectId === ui.currentProject?.id
  const store = useRFStore.getState()
  let notify = false
  for (const { id } of missing) {
    ids.add(id)
    if (!active || !store.nodes.some(node => node.id === id && !node.data.saveUnavailable)) continue
    store.patchNodeDataWithoutHistory(id, { saveUnavailable: true })
    notify = true
  }
  if (notify) toast('部分节点在服务端不可用，修改仅保留在当前页面。请先复制内容，再核对画布或访问权限。', 'error')
}

// 限定到可安全分离的普通节点。不能静默改写组、引用或整组删除语义。
export function excludeRejectedNodes(flowId: string, graph: CanvasGraph): CanvasGraph {
  const missing = unavailable.get(flowId)
  if (missing?.size) {
    // 重新打开后可见的节点恢复正常。旧页面仍持有冲突草稿时不能用它覆盖重新可见的服务端内容。
    for (const node of getCachedCanvasGraph(flowId)?.nodes ?? []) {
      if (!missing.has(node.id)) continue
      if (useUIStore.getState().currentFlow.id === flowId && useRFStore.getState().nodes.some(n => n.id === node.id && n.data.saveUnavailable)) {
        throw new Error('节点访问状态已变化，请保留本地修改后重新打开画布核对')
      }
      missing.delete(node.id)
    }
    if (!missing.size) unavailable.delete(flowId)
  }
  const ids = new Set([...(rejected.get(flowId) ?? []), ...(missing ?? [])])
  if (!ids.size) return graph
  for (const node of graph.nodes) {
    if (ids.has(node.id)) {
      if (node.group_id || node.node_type !== 'task') throw new Error('不可用节点涉及分组，请核对画布后重试')
      continue
    }
    const refs = node.inputs.media_inputs
    if (node.connections.incoming.some(ref => ids.has(ref.id)) || (Array.isArray(refs) && refs.some(ref => ids.has(ref?.id)))) {
      throw new Error('引用的节点已不可用，请先移除失效引用')
    }
  }
  for (const id of ids) if (graph.nodes.some(node => node.id === id)) graph = removeGraphNode(graph, id)
  return graph
}

// 独立回读被拒批次。310140 只允许隔离原先已保存、当前缺失的普通任务，不能据此认定节点已删除。
export async function reconcileRejectedNodes(flowId: string, cards: Array<{ nodeId: string; data: CardBundle }>, desired?: CanvasGraph, code = 310135): Promise<void> {
  const remote = await fetchServerFlow(flowId)
  const projectId = getCachedServerFlow(flowId)?.projectData?.id
  if (remote.id !== flowId || (projectId && projectId !== remote.projectData?.id)) {
    throw new Error('回读画布身份不一致，无法核对节点状态')
  }
  const ids = new Set((remote.data as CanvasGraph).nodes.map(node => node.id))
  const missing = cards.flatMap(card => card.data.nodes).filter(node => !ids.has(node.id))
  const baseline = getCachedCanvasGraph(flowId)
  if (!baseline) throw new Error('画布尚未加载，无法核对已删除节点')
  if (code === 310140) {
    const prior = new Map(baseline.nodes.map(node => [node.id, node]))
    if (!missing.length || missing.some(node => {
      const old = prior.get(node.id)
      return node.group_id || node.node_type !== 'task' || !old || old.group_id || old.node_type !== 'task'
    })) throw new Error('节点保存失败，无法确认资源状态，请核对画布和访问权限。修改仅保留在当前页面。')
    // 只移除本次核实的缺项，不能提前确认同批其他卡或覆盖本地未提交编辑。
    const next = missing.reduce((graph, node) => removeGraphNode(graph, node.id), baseline)
    commitServerFlowGraph(flowId, next)
    noteUnavailableNodes(flowId, baseline, next, remote.projectData?.id)
    return
  }
  // 多个新节点都不在回读结果中时，不能猜测是哪一个被拒绝，也不能丢弃其他新节点。
  const confirmed = missing.filter(node => !node.group_id && node.node_type === 'task'
    && (missing.length === 1 || baseline.nodes.some(old => old.id === node.id)))
  if (!confirmed.length) {
    // 多个新 ID 同时缺失时不猜测。用户已移走全部候选后，不能继续卡住无关编辑。
    if (desired && missing.length && missing.every(node => !node.group_id
      && !baseline.nodes.some(old => old.id === node.id) && !desired.nodes.some(current => current.id === node.id))) return
    throw new Error('无法确定被拒绝的节点，本批修改尚未保存。请先复制需要保留的内容，再核对画布。')
  }
  const blocked = rejected.get(flowId) ?? new Set<string>()
  let next = baseline
  for (const node of confirmed) {
    blocked.add(node.id)
    if (baseline.nodes.some(old => old.id === node.id)) next = removeGraphNode(next, node.id)
  }
  rejected.set(flowId, blocked)
  if (next !== baseline) commitServerFlowGraph(flowId, next)
  const ui = useUIStore.getState()
  if (ui.currentFlow.id !== flowId || !ui.currentProject?.id || ui.currentProject.id !== remote.projectData?.id) return
  const key = chatStorageKey('checklist-nodes', ui.currentProject.id, flowId)
  const journal = readChatStorage(key) as { nodes?: Record<string, ChecklistNodeEntry> } | null
  const store = useRFStore.getState()
  for (const node of store.nodes) {
    if (!blocked.has(node.id)) continue
    const entry = journal?.nodes?.[node.id]
    const raw = node.data.graphNode as CanvasGraph['nodes'][number] | undefined
    // 仅回退自动补位的原样空卡。并发输入、执行结果、用户位置及后续连线均应受到保护。
    if (entry?.restored && !entry.protected && !entry.executed && !node.parentId
      && raw?.content.results.length === 0 && !node.data.jobId && !node.data.taskId && !node.data.videoTaskId
      && node.data.prompt === raw.inputs.prompt && entry.fingerprint === fingerprint(node, store.edges)) {
      store.deleteNode(node.id)
    } else {
      store.patchNodeDataWithoutHistory(node.id, { rejectedDeletedId: true,
        generationError: { phase: 'submit', message: '该节点已被删除，修改仅在当前页面保留。请复制内容到新节点后移除此卡。' } })
    }
  }
}
