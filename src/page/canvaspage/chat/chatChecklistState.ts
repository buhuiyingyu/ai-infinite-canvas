// 维护清单勾选、画布独立执行身份与文字操作来源，不把 UI 选择写入服务端卡片。
import type { MuseGenerationChecklist, MuseChecklistSource, MuseChecklistItem } from '@/api/museChatProtocol'
import { useAiChatRuntimeStore, type ChatMessage, type ChatSessionRuntimeState } from '@/stores/chatRuntimeStore'
import { useRFStore } from '@/stores/canvasStore'
import { useUIStore } from '@/stores/uiStore'
import { getCachedCanvasGraph } from '@/lib/flows/flowGraphAdapter'
import { chatStorageKey, readChatStorage } from './chatStorage'
import type { Node } from '@xyflow/react'
import type { GraphNode } from '../graphDocument'
import { canvasSubmissionKey, useCanvasSubmissionState } from '../runner/canvasGeneration'

export type ChecklistNodeEntry = {
  checklistId: string; fingerprint: string; version: number; pending?: boolean; protected?: boolean
  deleted?: boolean; executed?: boolean; independentJobId?: string; restored?: boolean
}

// 发送受理先写运行态 jobId，重开画布时则从正式图的 status 读取原任务。
export function checklistNodeJobId(node: Node): string | undefined {
  if (typeof node.data.jobId === 'string') return node.data.jobId
  const taskId = node.data.kind === 'video' ? node.data.videoTaskId : node.data.taskId
  if (typeof taskId === 'string') return taskId
  return (node.data.graphNode as GraphNode | undefined)?.status?.job_id ?? undefined
}

// 按当前画布读取落位日志，勾选保护和进度展示共用相同作用域。
function checklistNodeEntries() {
  const ui = useUIStore.getState()
  const journal = readChatStorage(chatStorageKey('checklist-nodes', ui.currentProject?.id ?? '', ui.currentFlow.id ?? '')) as { nodes?: Record<string, ChecklistNodeEntry> } | null
  return journal?.nodes
}

// 仅待确认时认领原节点的新任务。后续确认、取消和重试只沿用已记录的独立任务，不借用新绑定。
export function checklistCanvasJobs(card: MuseGenerationChecklist, nodes = useRFStore.getState().nodes): Map<string, string> {
  const jobs = new Map<string, string>()
  if (card.read_only) return jobs
  const entries = checklistNodeEntries()
  const byId = card.status === 'awaiting' ? new Map(nodes.map(node => [node.id, node])) : undefined
  for (const item of card.items) {
    if (!item.node_id) continue
    const entry = entries?.[item.node_id]
    const original = entry?.checklistId === card.checklist_id && entry.version === card.version ? entry.independentJobId : undefined
    let jobId = original
    if (byId) {
      const output = card.outputs?.filter(output => output.task_item_id === item.task_item_id && output.node_id === item.node_id).at(-1)
      const node = byId.get(item.node_id)
      jobId = output?.job_id ?? original ?? (node?.data.kind === item.node_type ? checklistNodeJobId(node) : undefined)
    }
    if (jobId) jobs.set(item.task_item_id, jobId)
  }
  return jobs
}

// 全部任务均有受理身份才结束悬浮，取消勾选、暂时锁定和空清单都不代表已发送。
export function isChecklistFullySent(card: MuseGenerationChecklist, jobs = checklistCanvasJobs(card)): boolean {
  return card.items.length > 0 && jobs.size === card.items.length
}

// 发送尚未受理时保留原勾选，阻止并发提交或取消。重试锁和受理后的等待不占用清单。
export function isChecklistItemSending(item: MuseChecklistItem, submissions = useCanvasSubmissionState.getState()): boolean {
  const ui = useUIStore.getState()
  return Boolean(item.node_id && submissions[canvasSubmissionKey(ui.currentProject?.id, ui.currentFlow.id, item.node_id, item.node_type)] === true)
}
// 版本键用于隔离旧清单的选择，不能复用失效动作。
export function checklistSelectionKey(card: MuseGenerationChecklist): string { return JSON.stringify([card.checklist_id, card.version]) }
// 只有最新有效动作可以执行；普通计划和只读旧版仅显示内容。
export function isChecklistActionable(card: MuseGenerationChecklist): boolean {
  return card.status === 'awaiting' && !card.read_only && Boolean(card.action_id) && Boolean(card.actions?.length)
}
// 只有明确删除的卡片显示已删除。落位记录只能证明曾在本地展示，不能证明首次保存成功。
export function checklistNodeAvailability(item: MuseChecklistItem): 'available' | 'pending' | 'deleting' | 'deleted' | 'unknown' {
  const id = item.node_id
  if (!id) return 'unknown'
  const store = useRFStore.getState()
  const node = store.nodes.find(value => value.id === id)
  if (node) return node.data.rejectedDeletedId ? 'deleted' : node.data.saveUnavailable ? 'unknown' : 'available'
  const ui = useUIStore.getState()
  if (ui.pendingInitialView) return 'pending'
  const entry = checklistNodeEntries()?.[id]
  if (entry?.pending) return 'pending'
  const graph = getCachedCanvasGraph(ui.currentFlow.id)
  if (graph?.nodes.some(value => value.id === id)) return 'deleting'
  if (entry?.deleted) {
    return ui.isDirty && !graph ? 'deleting' : 'deleted'
  }
  return entry || graph ? 'unknown' : 'pending'
}

// 删除项立即退出本轮选择，已受理或独立执行的项仍不得授权第二次生成。
export function selectedChecklistItems(card: MuseGenerationChecklist, runtime: Pick<ChatSessionRuntimeState, 'checklistSelections'>): string[] {
  const selected = runtime.checklistSelections?.[checklistSelectionKey(card)] ?? card.selected_item_ids
  return selected.filter(id => {
    const item = card.items.find(item => item.task_item_id === id)
    return item ? isChecklistNodeSelectable(item, card) : false
  })
}
// 点击勾选或定位时明确记录文字修订来源，避免多张等待卡时猜测用户目标。
export function selectChecklistSource(sessionId: string, messageId: string, card: MuseGenerationChecklist, selected?: string[]): void {
  useAiChatRuntimeStore.getState().updateSessionRuntime(sessionId, current => ({ ...current,
    checklistSource: { checklistId: card.checklist_id, version: card.version, messageId },
    ...(selected ? { checklistSelections: { ...current.checklistSelections, [checklistSelectionKey(card)]: selected } } : {}),
  }))
}
// 全部独立发送后不再作为修订来源；没有手选来源时只自动采用唯一有效清单。
export function readChecklistSource(runtime: ChatSessionRuntimeState): MuseChecklistSource | undefined {
  const candidates = runtime.messages.flatMap(message => (message.parts ?? []).flatMap(part =>
    part.type === 'card.generation_checklist' && isChecklistActionable(part) && !isChecklistFullySent(part) ? [{ message, card: part }] : []))
  const selected = runtime.checklistSource
  const target = selected ? candidates.find(({ message, card }) => message.id === selected.messageId
    && card.checklist_id === selected.checklistId && card.version === selected.version) : candidates.length === 1 ? candidates[0] : undefined
  if (!target?.message.runId || !target.card.action_id) return undefined
  return { checklist_id: target.card.checklist_id, version: target.card.version, selected_item_ids: selectedChecklistItems(target.card, runtime),
    run_id: target.message.runId, action_id: target.card.action_id }
}
// 汇总等待清单时保留每个消息的所属轮次。
export function latestChecklists(messages: ChatMessage[]): MuseGenerationChecklist[] {
  const cards = messages.flatMap(message => (message.parts ?? []).filter((part): part is MuseGenerationChecklist => part.type === 'card.generation_checklist'))
  return cards.filter(card => !cards.some(other => other.checklist_id === card.checklist_id && other.version > card.version))
}

// 检查节点是否已有任务身份，供选择校验和删除前后的执行保护共用。
export function hasChecklistNodeJob(node: Node): boolean {
  return Boolean(node.data.jobId || node.data.taskId || node.data.videoTaskId
    || (node.data.graphNode as { status?: { job_id?: string | null } } | undefined)?.status?.job_id)
}
// 只允许已有节点和首次落位中的任务参与选择，已执行记录阻止删除后重复生成。
export function isChecklistNodeSelectable(item: MuseChecklistItem, card?: MuseGenerationChecklist): boolean {
  if (!item.node_id || !item.model || card?.outputs?.some(output => output.task_item_id === item.task_item_id)) return false
  const state = checklistNodeAvailability(item)
  if (state !== 'available' && state !== 'pending') return false
  const store = useRFStore.getState()
  if (checklistNodeEntries()?.[item.node_id]?.executed) return false
  return ![...store.nodes, ...store.historyPast.flatMap(graph => graph.nodes)].some(node => node.id === item.node_id && hasChecklistNodeJob(node))
}
