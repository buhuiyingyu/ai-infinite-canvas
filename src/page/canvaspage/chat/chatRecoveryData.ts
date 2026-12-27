// 聊天恢复记录的静态类型与事务身份保护，不检查载荷和展示字段。
import type { MuseChatRequest } from '@/api/museChatProtocol'
export type ActiveChatRunPointer = {
  sessionKey: string; runId: string; updatedAt: number; requestId?: string; userMessageId?: string; assistantMessageId?: string
  canvasProjectId?: string; canvasFlowId?: string
}
export type PendingChatSubmission = {
  payload: MuseChatRequest; createdAt: number; phase: 'preparing' | 'canvas_saved' | 'posting'; acceptedRunId?: string; conflictRunId: string | null
  display: {
    text: string; skillRefs?: MuseChatRequest['skillRefs']; skills?: { key: string; name: string }[]; museRefs?: MuseChatRequest['museRefs']
    assets?: { title: string; url: string; textContent?: string; nodeId?: string; thumbnailUrl?: string
      mediaType?: 'image' | 'video' | 'audio' | 'text' | 'entity'; isAssetRegistered?: boolean; auditStatus?: 'PROCESSING' | 'SUCCESS' | 'FAILED' }[]
  }
  referenceNodes: { id: string; label: string; data: Record<string, unknown>; inserted: boolean
    type: 'taskNode' | 'groupNode'; position: { x: number; y: number }; parentId?: string }[]
}

// 事务身份用于锁和去重，不能缺失；不检查其他业务字段或 ID 格式。
export function isChatIdentity(value: unknown): value is string { return typeof value === 'string' && Boolean(value.trim()) }

// 从本地记录识别真实运行身份，不校验时间戳或展示字段。
export function hasActiveRunIdentity(value: unknown): value is ActiveChatRunPointer {
  const pointer = value as ActiveChatRunPointer | null
  return Boolean(pointer && isChatIdentity(pointer.sessionKey) && isChatIdentity(pointer.runId) && !pointer.runId.startsWith('m_ai_'))
}

// 只核对去重身份、受理证据和提交阶段；请求正文、展示快照与节点字段直接保留。
export function hasPendingSubmissionIdentity(value: unknown): value is PendingChatSubmission {
  const pending = value as PendingChatSubmission | null
  return Boolean(pending && pending.payload
    && [pending.payload.sessionId, pending.payload.requestId, pending.payload.projectId, pending.payload.flowId].every(isChatIdentity)
    && (pending.phase === 'preparing' || pending.phase === 'canvas_saved' || pending.phase === 'posting')
    && (pending.acceptedRunId === undefined || isChatIdentity(pending.acceptedRunId))
    && (pending.conflictRunId === null || isChatIdentity(pending.conflictRunId)))
}
