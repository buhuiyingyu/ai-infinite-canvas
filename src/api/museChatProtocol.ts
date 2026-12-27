// Muse Chat 三卡协议：HTTP 外层保留各自命名，SSE 与公开 parts 使用下划线字段。
import type { SkillRef } from './skillRef'
import type { CanvasMediaInput } from './canvasGeneration'
import type { CanvasModelParameterValue } from './canvasModels'

export type MuseRef = { type: 'entity' | 'image' | 'video' | 'audio' | 'text'; id: string; name: string; range?: [number, number][] }
export type MusePosition = { message_id: string; part_index: number }
export type MuseActionButton<Action extends MuseResumeRequest['action'] = MuseResumeRequest['action']> = { action: Action; label: string }
// 问询和生成清单只支持确认与取消，只有 Todo 后续停点允许继续。
export type MuseCardBase<Action extends MuseResumeRequest['action'] = 'submit' | 'cancel'> = MusePosition & {
  action_id?: string | null; actions?: MuseActionButton<Action>[]; read_only?: boolean
}
export type MuseAnswers = Record<string, string | null>
export type MuseQuestion = {
  id: string; header?: string | null; question: string; description?: string
  options: { label: string; value: string; recommended?: boolean }[]; multi_select: boolean
}
export type MuseAskCard = MuseCardBase & {
  type: 'card.ask_user'; status: 'awaiting' | 'answered' | 'cancelled'; questions: MuseQuestion[]
  answers?: MuseAnswers; skills?: { key: string; name: string; source: 'manual' | 'recommended' }[]
}
export type MuseTodoItem = {
  id: string; content: string; status: 'pending' | 'in_progress' | 'completed' | 'abandoned'
  pause_after?: boolean; output_count?: number; kind?: string; model?: string; reference_ids?: string[]; artifact_ids?: string[]
}
export type MuseTodoCard = MuseCardBase<MuseResumeRequest['action']> & {
  type: 'card.todo_list'; plan_id: string; items: MuseTodoItem[]
  status?: 'awaiting' | 'confirmed' | 'cancelled'; point?: number; approved_ids?: string[]; waiting_ids?: string[]
}
export type MuseChecklistItem = {
  task_item_id: string; node_id?: string; node_type: 'image' | 'video'; name: string; prompt: string
  model?: { id: string; name: string }; capability?: string; params: Record<string, CanvasModelParameterValue | null>
  media_inputs: CanvasMediaInput[]; skill_refs: SkillRef[]
}
export type MuseChecklistOutput = {
  task_item_id: string; item_id: string; attempt_id: string; node_id: string; job_id?: string
  status: 'unknown' | 'submitted' | 'failed' | 'cancelled'; error_code?: string; error_message?: string
}
export type MuseGenerationChecklist = MuseCardBase & {
  type: 'card.generation_checklist'; checklist_id: string; version: number
  status?: 'awaiting' | 'confirmed' | 'cancelled'; selected_item_ids: string[]; items: MuseChecklistItem[]; outputs?: MuseChecklistOutput[]
}
export type MuseCard = MuseAskCard | MuseTodoCard | MuseGenerationChecklist
export type MuseTextPart = MusePosition & { type: 'output_text'; text: string; status: 'running' | 'completed' | 'failed' }
export type MuseActivityName = 'thinking' | 'skill_load' | 'file_read'
export type MuseActivityPart = MusePosition & {
  type: MuseActivityName; id: string; display_name: string; status: 'in_progress' | 'completed' | 'failed'
  name?: string; source?: 'manual' | 'recommended'; text?: string; summary?: unknown
}
export const museToolNames = ['query_canvas', 'get_nodes', 'get_job_results', 'query_visual_entities', 'get_entity',
  'get_storyboard', 'get_uploaded_assets', 'generate_text', 'generate_image', 'generate_video', 'edit_image',
  'edit_video', 'cancel_tasks', 'save_storyboard', 'set_main_image'] as const
export type MuseToolName = typeof museToolNames[number]
export type MuseToolPart = MusePosition & {
  type: MuseToolName; name: string; tool_call_id: string; display_name: string
  status: 'running' | 'succeeded' | 'failed' | 'cancelled'; started_at?: string; finished_at?: string; duration_ms?: number
}
export type MuseMediaPart = MusePosition & {
  type: 'media'; status: 'submitted' | 'in_progress' | 'succeeded' | 'failed' | 'cancelled'
  job_id: string; node_id?: string | null; kind: string; checklist_id?: string; version?: number; task_item_id?: string; attempt_id?: string
  asset_id?: string; error_code?: string; error_message?: string; retryable?: boolean
  result?: { url: string | null; thumbnail_url: string | null; mime_type: string | null; width: number | null; height: number | null; duration_ms: number | null } | null
}
export type MuseAuditMaterial = {
  node_id: string; result_id: string; asset_id: string
  status: 'PROCESSING' | 'SUCCESS' | 'FAILED' | 'UNKNOWN'
  error_code?: 'ASSET_AUDIT_REJECTED' | 'ASSET_AUDIT_TIMEOUT' | 'ASSET_AUDIT_UNKNOWN' | 'ASSET_AUDIT_EXPIRED'
}
export type MuseAssetAuditPart = MusePosition & {
  type: 'media.asset_audit'; event_id: string; job_id: string; node_id: string; audit_revision: number
  materials: MuseAuditMaterial[]
}
export type MusePart = MuseTextPart | MuseActivityPart | MuseToolPart | MuseCard | MuseMediaPart | MuseAssetAuditPart
export type MuseMessageStatus = 'in_progress' | 'paused' | 'completed' | 'cancelled' | 'failed'
type BaseMessage = { id: string; runId: string; createdAt: string }
export type MuseAssistant = BaseMessage & { role: 'assistant'; index: number; status?: MuseMessageStatus; parts: MusePart[] }
export type MuseHistoryItem = MuseAssistant | (BaseMessage & {
  role: 'user'; content: string; skillRefs?: SkillRef[]; skills: { key: string; name: string }[]; museRefs: MuseRef[]; museAssets: Record<string, unknown>[]
})
export type MuseHistoryRequest = { sessionId: string; cursor?: string | null; size?: number }
export type MuseHistoryPage = {
  items: MuseHistoryItem[]; nextCursor: string | null; hasMore: boolean; total: null
  activeRun: { runId: string; waiting: boolean; pendingAsk: boolean } | null
}
type LifecycleEvents = {
  // 首次受理必须有匹配的请求身份。续接已知运行时首帧可能不再提供有效请求身份。
  initial: { request_id?: string | null; run_id: string }
  'message.created': { message_id: string; index: number }
  'message.resumed': { message_id: string; index: number }
  'message.snapshot': { message_id: string; index: number; status: MuseMessageStatus; parts: MusePart[] }
  'message.paused': { message_id: string; action_id: string }
  'message.completed': { message_id: string }
  'message.cancelled': { message_id: string; aborted_by?: 'user' | 'plan_cancelled' }
  'message.failed': { message_id: string; code: string }
  'output_text.in_progress': MusePosition
  'output_text.delta': MusePosition & { delta: string }
  'output_text.completed': MusePosition
  'output_text.failed': MusePosition
  'card.ask_user': Omit<MuseAskCard, 'type'>
  'card.todo_list': Omit<MuseTodoCard, 'type'>
  'card.generation_checklist': Omit<MuseGenerationChecklist, 'type'>
  error: { message: string; code: string; action_id?: string }
  done: { reason: 'finished' | 'awaiting_user' | 'aborted' | 'error'; notice?: string; action_id?: string; aborted_by?: 'user' | 'plan_cancelled' }
}
type ActivityEvents = { [K in `${MuseActivityName}.${'in_progress' | 'completed' | 'failed'}`]: Omit<MuseActivityPart, 'type' | 'status'> }
  & { [K in `${MuseActivityName}.delta`]: MusePosition & { id: string; delta: string } }
type ToolEvents = { [K in `${MuseToolName}.${'in_progress' | 'completed' | 'failed'}`]: Omit<MuseToolPart, 'type' | 'status'> }
type MediaEvents = { [K in `media.${'submitted' | 'in_progress' | 'completed' | 'failed' | 'cancelled'}`]: Omit<MuseMediaPart, 'type' | 'status'> }
export type MuseEventData = LifecycleEvents & ActivityEvents & ToolEvents & MediaEvents
  & { 'media.asset_audit': Omit<MuseAssetAuditPart, 'type'> }
export type MuseStreamEvent = { [K in keyof MuseEventData]: { event: K; data: MuseEventData[K] } }[keyof MuseEventData]
// 浏览器提交快照保留原载荷；HTTP 发送时仅映射本层字段，不改写素材对象。
export type MuseChecklistSource = { checklist_id: string; version: number; selected_item_ids: string[]; run_id: string; action_id: string }
export type MuseChatRequest = {
  sessionId: string; requestId: string; prompt: string; projectId: string; flowId: string; museMode: 'image' | 'video' | 'agent'
  museRefs?: MuseRef[]; museAssets?: Record<string, unknown>[]; skillRefs?: SkillRef[]
  generationOptions?: { image?: { model: string; params: Record<string, unknown> }; video?: { model: string; params: Record<string, unknown> } }
  generationChecklist?: MuseChecklistSource
}
export type MuseResumeRequest = { session_id: string; run_id: string; action_id: string } & (
  { card_type: 'ask_user'; action: 'submit'; data: { answers: MuseAnswers } }
  | { card_type: 'todo_list'; action: 'submit' | 'continue'; data: Record<string, never> }
  | { card_type: 'generation_checklist'; action: 'submit'; data: Pick<MuseChecklistSource, 'checklist_id' | 'version' | 'selected_item_ids'> }
  | { card_type: 'ask_user' | 'todo_list' | 'generation_checklist'; action: 'cancel'; data: Record<string, never> }
)
