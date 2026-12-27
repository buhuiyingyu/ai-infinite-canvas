// 统一归并实时、快照和历史公开片段；消息位置、卡片版本和 Job 身份分别约束更新。
import type { MusePart, MuseStreamEvent, MuseToolPart, MuseCard } from '@/api/museChatProtocol'
import { trackStreamText } from './streamTextAnimation'
import type { ChatMessage } from '@/stores/chatRuntimeStore'
import { assetAuditEventKey, collectAssetAuditEventIds, hasAssetAuditBinding, protectAssetAuditPart } from './chatAssetAuditParts'
export type ChatPart = MusePart
export type PartEvent = Exclude<MuseStreamEvent, { event: 'initial' | 'error' | 'done' | `message.${string}` }>

// 识别独立三卡；仅用于展示和动作分发，不读取旧工具嵌套字段。
export function isMuseCard(part: MusePart): part is MuseCard {
  return part.type === 'card.ask_user' || part.type === 'card.todo_list' || part.type === 'card.generation_checklist'
}
// 正文只从公开文本派生；审核片段保留独立位置和本窗口去重身份。
export function withMessageParts(message: ChatMessage, parts: ChatPart[]): ChatMessage {
  const ordered = [...parts].sort((a, b) => a.part_index - b.part_index)
  const ids = collectAssetAuditEventIds(message, ordered)
  return { ...message, ...(ids ? { assetAuditEventIds: ids } : {}), parts: ordered, content: ordered.flatMap(part => part.type === 'output_text' ? [part.text] : []).join('') }
}
// 比较原位置上的业务身份；相同位置出现另一 Job 不能覆盖已经核对的任务。
function sameIdentity(a: MusePart, b: MusePart): boolean {
  if (a.type !== b.type) return false
  if (a.type === 'media.asset_audit' && b.type === a.type) return a.job_id === b.job_id && a.node_id === b.node_id && a.message_id === b.message_id
  if (a.type === 'media' && b.type === 'media') return a.job_id === b.job_id && a.node_id === b.node_id
    && a.attempt_id === b.attempt_id && a.task_item_id === b.task_item_id && a.checklist_id === b.checklist_id && a.version === b.version
  if (a.type === 'card.generation_checklist' && b.type === a.type) return a.checklist_id === b.checklist_id && a.version === b.version
  if (a.type === 'card.todo_list' && b.type === a.type) return a.plan_id === b.plan_id
  if ('tool_call_id' in a && 'tool_call_id' in b) return a.tool_call_id === b.tool_call_id
  if ('id' in a && 'id' in b) return a.id === b.id
  return true
}
// 已知终态不受旧帧回退；同一 Todo 的新动作是新的停点，允许继续等待。
function protectPart(previous: MusePart, next: MusePart): MusePart {
  if (previous.type === 'card.generation_checklist' && next.type === previous.type && previous.checklist_id === next.checklist_id
    && previous.version !== next.version) return previous.version > next.version ? previous : next
  if (!sameIdentity(previous, next)) throw new Error('消息片段身份冲突，请恢复会话')
  if (previous.type === 'media.asset_audit' && next.type === previous.type) return protectAssetAuditPart(previous, next)
  if (previous.type === 'media' && next.type === 'media') {
    if (['succeeded', 'failed', 'cancelled'].includes(previous.status)) return { ...next, ...previous,
      ...(next.status === previous.status && next.result ? { result: next.result } : {}) }
    if (previous.status === 'in_progress' && next.status === 'submitted') return previous
  }
  if (previous.type === 'output_text' && next.type === 'output_text' && previous.status !== 'running' && next.status === 'running') return previous
  if (previous.type === 'card.generation_checklist' && next.type === previous.type) {
    const outputs = new Map((previous.outputs ?? []).map(output => [output.attempt_id, output]))
    for (const output of next.outputs ?? []) {
      const old = outputs.get(output.attempt_id)
      if (old && (old.node_id !== output.node_id || old.task_item_id !== output.task_item_id || old.job_id && output.job_id && old.job_id !== output.job_id)) throw new Error('清单尝试回执冲突，请恢复会话')
      outputs.set(output.attempt_id, old?.job_id || old && old.status !== 'unknown' && output.status === 'unknown' ? old : output)
    }
    next = { ...next, ...(previous.read_only ? { read_only: true } : {}), ...(outputs.size ? { outputs: [...outputs.values()] } : {}) }
  }
  if (isMuseCard(previous) && isMuseCard(next) && previous.status && previous.status !== 'awaiting' && next.status === 'awaiting'
    && (previous.type !== 'card.todo_list' || previous.action_id === next.action_id)) return previous
  if (!isMuseCard(previous) && previous.type !== 'output_text' && previous.type !== 'media' && previous.type !== 'media.asset_audit'
    && !['running', 'in_progress'].includes(previous.status) && 'status' in next && next.status !== undefined && ['running', 'in_progress'].includes(next.status)) return previous
  return next
}
// 全量快照覆盖正文；媒体终态、审核修订及审核事件去重记录均不回退。
export function mergeMuseSnapshot(message: ChatMessage, parts: MusePart[]): ChatMessage {
  const previous = message.parts ?? []
  const merged = parts.map(part => {
    const old = previous.find(value => value.part_index === part.part_index)
    if (old && part.type === 'media.asset_audit' && message.assetAuditEventIds?.includes(assetAuditEventKey(part))) return old
    return old ? protectPart(old, part) : part
  })
  for (const part of previous) if ((part.type === 'media' || part.type === 'media.asset_audit') && !merged.some(value => value.part_index === part.part_index)) merged.push(part)
  return withMessageParts(message, merged)
}
// 按事件生成或更新公开片段；新正文可从首个 delta 开始，终态后的迟到增量被忽略。
function reducePart(previous: MusePart | undefined, event: PartEvent): MusePart | undefined {
  const name = event.event
  const data = event.data
  if (name === 'media.asset_audit') return { ...event.data, type: 'media.asset_audit' }
  if (name.startsWith('card.')) return { ...data, type: name } as MuseCard
  const [type, phase] = name.split('.')
  if (type === 'output_text') {
    if (previous?.type === 'output_text' && previous.status !== 'running') return previous
    const text = previous?.type === 'output_text' ? previous.text : ''
    return { message_id: data.message_id, part_index: data.part_index, type: 'output_text', text: text + ('delta' in data ? data.delta : ''),
      status: phase === 'completed' ? 'completed' : phase === 'failed' ? 'failed' : 'running' }
  }
  if (type === 'media') return { ...data, type: 'media', status: phase === 'completed' ? 'succeeded' : phase } as MusePart
  if (['thinking', 'skill_load', 'file_read'].includes(type)) {
    if (phase === 'delta') {
      if (!previous || !('id' in previous)) return undefined
      if (previous.status !== 'in_progress') return previous
      return { ...previous, text: (previous.text ?? '') + ('delta' in data ? data.delta : '') }
    }
    return { ...previous, ...data, type, status: phase } as MusePart
  }
  return { ...previous, ...data, type, status: phase === 'in_progress' ? 'running' : phase === 'completed' ? 'succeeded' : 'failed' } as MuseToolPart
}
// 跨轮事件按原消息归位，仅对接纳的正文和公开思考记录渐显；审核沿用连接缓存和取消保护。
export function applyMusePartEvent(messages: ChatMessage[], event: PartEvent): ChatMessage[] | null {
  const owner = messages.find(message => message.id === event.data.message_id)
  if (!owner) return null
  if (event.event === 'media.asset_audit') {
    if (owner.messageStatus === 'cancelled' || owner.assetAuditEventIds?.includes(assetAuditEventKey(event.data))) return messages
    if (!hasAssetAuditBinding(owner, event.data)) return null
  }
  const previous = owner.parts?.find(part => part.part_index === event.data.part_index)
  const next = reducePart(previous, event)
  if (!next) return null
  const part = previous ? protectPart(previous, next) : next
  if (part !== previous && (part.type === 'output_text' || part.type === 'thinking')) {
    trackStreamText(part, previous?.type === part.type ? previous : undefined)
  }
  const updated = messages.map(message => message.id !== owner.id ? message : withMessageParts(message,
    [...(message.parts ?? []).filter(value => value.part_index !== part.part_index), part]))
  return protectChecklistVersions(updated)
}

// 已见新版时旧版不可重新打开动作；保留原位置和旧版内容用于历史查看。
export function protectChecklistVersions(messages: ChatMessage[]): ChatMessage[] {
  const latest = new Map<string, number>()
  for (const message of messages) for (const part of message.parts ?? []) if (part.type === 'card.generation_checklist') latest.set(part.checklist_id, Math.max(latest.get(part.checklist_id) ?? 0, part.version))
  return messages.map(message => {
    const stale = message.parts?.some(part => part.type === 'card.generation_checklist' && !part.read_only && part.version < latest.get(part.checklist_id)!)
    return stale ? withMessageParts(message, message.parts!.map(part => part.type === 'card.generation_checklist' && part.version < latest.get(part.checklist_id)! ? { ...part, read_only: true } : part)) : message
  })
}
