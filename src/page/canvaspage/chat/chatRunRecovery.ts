// 将待确认提交与真实运行身份保存在同一条记录，受理转换不留下身份丢失窗口。
import type { MuseChatRequest } from '@/api/museChatProtocol'
import { hasActiveRunIdentity, hasPendingSubmissionIdentity, type ActiveChatRunPointer, type PendingChatSubmission } from './chatRecoveryData'
import { chatStorageKey, isChatStorageVolatile, readChatStorage, writeChatStorage } from './chatStorage'
export type { ActiveChatRunPointer, PendingChatSubmission } from './chatRecoveryData'

export const CHAT_SUBMISSION_RETRY_WINDOW_MS = 24 * 60 * 60 * 1000
type RecoveryRecord = { activeRun: unknown; pendingSubmission: unknown; invalidRecord?: unknown }

// 只识别当前双槽记录；其他形态记为损坏，不将旧单条提交重新解释为当前待提交任务。
function readRecord(sessionKey: string): RecoveryRecord {
  const raw = readChatStorage(chatStorageKey('recovery', sessionKey))
  if (raw === null) return { activeRun: null, pendingSubmission: null }
  if (raw && typeof raw === 'object' && 'activeRun' in raw && 'pendingSubmission' in raw) return raw as RecoveryRecord
  return { activeRun: null, pendingSubmission: null, invalidRecord: raw }
}

// 仅核对事务身份后返回原记录；保留受理证据，避免将本地失败当成请求未发送。
export function readChatRecoveryState(sessionKey: string) {
  const record = readRecord(sessionKey)
  const activeRun = hasActiveRunIdentity(record.activeRun) && record.activeRun.sessionKey === sessionKey ? record.activeRun : null
  const pendingSubmission = hasPendingSubmissionIdentity(record.pendingSubmission) && record.pendingSubmission.payload.sessionId === sessionKey ? record.pendingSubmission : null
  const damaged = 'invalidRecord' in record || (record.activeRun !== null && !activeRun) || (record.pendingSubmission !== null && !pendingSubmission)
  const error = damaged ? '恢复记录损坏或无法读取，发送当前输入时将替换本地恢复记录'
    : isChatStorageVolatile(chatStorageKey('recovery', sessionKey)) ? '恢复记录尚未保存到浏览器，刷新可能丢失，请重试保存'
      : pendingSubmission?.acceptedRunId ? '请求已受理，但素材尚未完成落图' : ''
  return { activeRun, pendingSubmission, damaged, error, fingerprint: JSON.stringify(record) }
}

// 保存真实运行身份；匹配请求时保留受理证据，防止本地失败导致重复 POST。
export function writeActiveChatRunPointer(input: ActiveChatRunPointer): boolean {
  if (!input.runId || input.runId.startsWith('m_ai_')) throw new Error('不能保存本地占位运行 ID')
  const previous = readActiveChatRunPointer(input.sessionKey)
  const activeRun = { ...(previous?.runId === input.runId ? previous : {}), ...input }
  if (!hasActiveRunIdentity(activeRun)) throw new Error('运行身份无效')
  const record = readRecord(input.sessionKey)
  const pending = readPendingChatSubmission(input.sessionKey)
  const matchesSubmission = pending && pending.payload.requestId === input.requestId
  // 多个观察窗口对同一身份的核对不重复更新时间，避免存储通知互相触发恢复。
  if (previous && JSON.stringify({ ...previous, updatedAt: 0 }) === JSON.stringify({ ...activeRun, updatedAt: 0 })
    && (!matchesSubmission || pending.acceptedRunId === input.runId)) {
    return !isChatStorageVolatile(chatStorageKey('recovery', input.sessionKey))
  }
  return writeChatStorage(chatStorageKey('recovery', input.sessionKey), { ...record, activeRun,
    pendingSubmission: matchesSubmission ? { ...pending, acceptedRunId: input.runId } : record.pendingSubmission })
}
// 按会话读取已校验的运行身份，损坏问题由 readChatRecoveryState 单独呈现。
export function readActiveChatRunPointer(sessionKey: string): ActiveChatRunPointer | null {
  return readChatRecoveryState(sessionKey).activeRun
}
// done 或历史空闲只清除对应运行，不吞掉未知提交；旧终态不得清理新一轮。
export function clearActiveChatRunPointer(sessionKey: string, runId?: string): void {
  const record = readRecord(sessionKey)
  if (runId && readActiveChatRunPointer(sessionKey)?.runId !== runId) return
  writeChatStorage(chatStorageKey('recovery', sessionKey), { ...record, activeRun: null })
}
// POST 前核对提交身份并原样保存快照；主动新 Chat 持锁替换 pending，保留旧卡身份至 initial。
export function writePendingChatSubmission(payload: MuseChatRequest, display: PendingChatSubmission['display'], referenceNodes: PendingChatSubmission['referenceNodes'] = [], replacePrevious = false): void {
  const state = readChatRecoveryState(payload.sessionId)
  if (!replacePrevious && (state.damaged || state.pendingSubmission || state.activeRun)) throw new Error('请先处理当前会话的恢复记录')
  const pendingSubmission: PendingChatSubmission = { payload, display, referenceNodes, createdAt: Date.now(), phase: 'preparing', conflictRunId: null }
  if (!hasPendingSubmissionIdentity(pendingSubmission)) throw new Error('提交身份或阶段无效')
  if (!writeChatStorage(chatStorageKey('recovery', payload.sessionId), { activeRun: state.activeRun, pendingSubmission })) {
    throw new Error('无法保存发送记录，本次尚未发送，请重试保存后再提交')
  }
}

// initial 检查真实身份并一次写入受理记录；失败仍保留内存身份，不重复发送。
export function acceptChatSubmission(input: ActiveChatRunPointer & { requestId: string }): boolean {
  if (!hasActiveRunIdentity(input)) throw new Error('运行身份无效')
  const record = readRecord(input.sessionKey)
  const pending = readPendingChatSubmission(input.sessionKey)
  if (pending && pending.payload.requestId !== input.requestId) throw new Error('受理身份与待确认提交不一致')
  return writeChatStorage(chatStorageKey('recovery', input.sessionKey), {
    activeRun: input, pendingSubmission: pending ? null : record.pendingSubmission,
  })
}

// 读取新格式提交的结构与事务身份；不根据业务参数、素材数量或引用范围判定能否发送。
export function readPendingChatSubmission(sessionKey: string): PendingChatSubmission | null {
  return readChatRecoveryState(sessionKey).pendingSubmission
}
// 服务端明确拒绝时只移除本次提交；409 必须保留请求以核对指定运行。
export function clearPendingChatSubmission(sessionKey: string, requestId: string): void {
  if (readPendingChatSubmission(sessionKey)?.payload.requestId !== requestId) return
  writeChatStorage(chatStorageKey('recovery', sessionKey), { ...readRecord(sessionKey), pendingSubmission: null })
}

// 保存本次准备中已插入的节点身份；必须仍是同一个待确认提交。
export function markChatReferenceInserted(sessionKey: string, requestId: string, nodeId: string): void {
  const pending = readPendingChatSubmission(sessionKey)
  if (!pending || pending.payload.requestId !== requestId) throw new Error('提交准备身份已变化')
  const pendingSubmission = { ...pending, referenceNodes: pending.referenceNodes.map(node => node.id === nodeId ? { ...node, inserted: true } : node) }
  if (!writeChatStorage(chatStorageKey('recovery', sessionKey), { ...readRecord(sessionKey), pendingSubmission })) throw new Error('节点准备记录保存失败，请先重试保存')
}

// 核对身份后持久化阶段、409 目标或落图快照；保留载荷及 posting 阶段，避免重试改变幂等正文。
export function updateChatSubmission(sessionKey: string, requestId: string, patch: Partial<Pick<PendingChatSubmission, 'phase' | 'conflictRunId' | 'referenceNodes'>>): void {
  const pending = readPendingChatSubmission(sessionKey)
  if (!pending || pending.payload.requestId !== requestId) throw new Error('提交准备身份已变化')
  const pendingSubmission = { ...pending, ...patch,
    phase: pending.phase === 'posting' ? 'posting' : patch.phase ?? pending.phase }
  if (!hasPendingSubmissionIdentity(pendingSubmission)) throw new Error('提交身份或阶段无效')
  if (!writeChatStorage(chatStorageKey('recovery', sessionKey), { ...readRecord(sessionKey), pendingSubmission })) {
    throw new Error('提交阶段保存失败，请先重试保存记录')
  }
}
