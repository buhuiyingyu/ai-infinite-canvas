// 合并最新消息分页与当前连接；parts 是助手的唯一展示来源。
import { mergeMuseSnapshot, protectChecklistVersions } from './museMessageParts'
import type { ChatMessage, ChatSessionRuntimeState } from '@/stores/chatRuntimeStore'
export type MergeableChatMessage = Pick<ChatMessage, 'id' | 'role' | 'content'> & Partial<ChatMessage>

// 本地临时身份只用于开流前展示，不参与服务端历史排序。
export function isMuseCanvasTempMessageId(id: string): boolean { return /^m_(user|ai)_/.test(id) }

// 实时正文继续采用本地分段，但历史中的更高审核修订必须及时归并。
function mergeLiveAuditHistory<T extends MergeableChatMessage>(local: T, history: T): T {
  const audits = history.parts?.filter(part => part.type === 'media.asset_audit') ?? []
  if (!audits.length) return local
  return { ...local, ...mergeMuseSnapshot({ ...local, ts: local.ts ?? '' }, [
    ...(local.parts ?? []).filter(part => part.type !== 'media.asset_audit'), ...audits,
  ]) }
}

// 有交集才保留旧页；活跃轮保护实时正文，同时接纳历史补齐的审核事实。
export function mergeMuseCanvasHistoryWithLocalMessages<T extends MergeableChatMessage>(history: T[], localMessages: T[], liveRunId?: string | null): T[] {
  const localById = new Map(localMessages.map(message => [message.id, message]))
  if (liveRunId === undefined) {
    const ids = new Set(history.map(message => message.id))
    const merged = history.map(message => {
      const local = localById.get(message.id)
      if (!local) return message
      if (local.phase === 'thinking') return mergeLiveAuditHistory(local, message)
      return message
    })
    return [...merged, ...localMessages.filter(message => !ids.has(message.id) && !isMuseCanvasTempMessageId(message.id))]
  }
  const mapped = history.map(message => {
    const local = localById.get(message.id)
    if (local && liveRunId && local.runId === liveRunId) return mergeLiveAuditHistory(local, message)
    return { ...message, submission: local?.submission, skillRefs: message.skillRefs ?? local?.skillRefs, skills: message.skills ?? local?.skills, notice: message.notice ?? local?.notice, error: message.error ?? local?.error, assets: message.assets ?? local?.assets }
  })
  const ids = new Set(history.map(message => message.id))
  const first = localMessages.findIndex(message => ids.has(message.id))
  if (first < 0) return [...mapped, ...localMessages.filter(message => (message.submission || (liveRunId && message.runId === liveRunId)) && !ids.has(message.id))]
  return [...localMessages.slice(0, first).filter(message => !ids.has(message.id) && !isMuseCanvasTempMessageId(message.id)),
    ...mapped, ...localMessages.slice(first).filter(message => !ids.has(message.id) && !isMuseCanvasTempMessageId(message.id))]
}

// 归并最新历史页，保留已展示消息的首次来源和本窗口已接纳的审核修订。
export function applyMuseCanvasHistoryPage(current: ChatSessionRuntimeState, page: { nextCursor: string | null; hasMore: boolean }, history: ChatMessage[], liveRunId?: string): ChatSessionRuntimeState {
  // 同一消息的历史快照可补齐正文，但不能回退已知 Job 终态或重新打开旧动作。
  const protectedHistory = history.map(message => {
    const local = current.messages.find(item => item.id === message.id)
    if (!local || message.role !== 'assistant') return message
    // 后台同步也会返回本次新增的回复，不能因此收起已展开的详情。
    const snapshot = { ...message, fromHistory: local.fromHistory }
    return local.parts && message.parts ? mergeMuseSnapshot({ ...snapshot, parts: local.parts, assetAuditEventIds: local.assetAuditEventIds }, message.parts) : snapshot
  })
  const retainsOldest = current.historyRevision > 0 && history.length > 0 && current.messages.some(message => message.id === history[0].id)
  return { ...current,
    messages: protectChecklistVersions(mergeMuseCanvasHistoryWithLocalMessages(protectedHistory, current.messages, liveRunId ?? null)),
    historyRevision: current.historyRevision + 1,
    historyNextCursor: retainsOldest ? current.historyNextCursor : page.nextCursor,
    historyHasMore: retainsOldest ? current.historyHasMore : page.hasMore,
  }
}
