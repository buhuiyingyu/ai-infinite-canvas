// 按新版公开事件分发 SSE；未知工具只在位置与调用身份完整时作为只读活动展示。
import { museToolNames, type MuseEventData, type MuseStreamEvent } from './museChatProtocol'
const eventNames = new Set<string>([
  'initial', 'error', 'done', ...['created', 'resumed', 'snapshot', 'paused', 'completed', 'cancelled', 'failed'].map(state => `message.${state}`),
  ...['in_progress', 'delta', 'completed', 'failed'].map(state => `output_text.${state}`),
  ...['thinking', 'skill_load', 'file_read'].flatMap(name => ['in_progress', 'delta', 'completed', 'failed'].map(state => `${name}.${state}`)),
  ...museToolNames.flatMap(name => ['in_progress', 'completed', 'failed'].map(state => `${name}.${state}`)),
  'card.ask_user', 'card.todo_list', 'card.generation_checklist',
  'media.asset_audit',
  ...['submitted', 'in_progress', 'completed', 'failed', 'cancelled'].map(state => `media.${state}`),
])
// 已知事件按契约消费；未来公开工具仅核对文档要求的身份，不执行工具或暴露内部载荷。
export function parseChatStreamEvent(event: string, raw: unknown): MuseStreamEvent | null {
  if (eventNames.has(event)) return { event, data: raw } as MuseStreamEvent
  const value = raw as Record<string, unknown>
  const [name, phase] = event.split('.')
  if (value && value.name === name && ['in_progress', 'completed', 'failed'].includes(phase)
    && typeof value.tool_call_id === 'string' && value.tool_call_id && typeof value.message_id === 'string' && value.message_id
    && Number.isInteger(value.part_index) && (value.part_index as number) > 0) return { event, data: raw } as MuseStreamEvent
  return null
}
// 允许已知事件和未来工具候选进入 JSON 解析，最终身份判断交给事件解析器。
export function isChatStreamEventName(event: string): event is keyof MuseEventData {
  return eventNames.has(event) || /^[a-z][a-z0-9_]*\.(in_progress|completed|failed)$/.test(event)
}
