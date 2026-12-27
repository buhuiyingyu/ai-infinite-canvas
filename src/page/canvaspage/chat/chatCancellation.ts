// 取消意图绑定请求或真实运行，绝不取消查询时碰巧出现的下一轮。
import { abortAgentsChatRun } from '@/api/chat'
import type { MuseCanvasRunControl } from './museCanvasRun'
import { clearActiveChatRunPointer, clearPendingChatSubmission, readActiveChatRunPointer, readPendingChatSubmission } from './chatRunRecovery'
import { chatStorageKey } from './chatStorage'
import { isChatIdentity } from './chatRecoveryData'
import { createUuid } from '@/lib/uuid'
import { notifyChatCommand, withChatWindowLock } from './chatWindowSync'
import { writeChatCancellationState } from './chatCancellationState'
import { useLiveChatRunStore } from '@/stores/liveChatRunStore'
import { useAiChatRuntimeStore } from '@/stores/chatRuntimeStore'
import { clearCancelledChatPlaceholders } from '../runner/canvasJobs'

type CancellationIntent = { operationId: string; runId: string; requestId: string; accepted: boolean; attempted: boolean }
const intents = new Map<string, CancellationIntent>()
// 按捕获的身份读取当前页面事务；旧 cancellation 存储不作为取消目标或状态依据。
function readIntent(key: string): CancellationIntent | null {
  const value = intents.get(key)
  return value && isChatIdentity(value.operationId) && (isChatIdentity(value.runId) || isChatIdentity(value.requestId)) ? value : null
}
// 查询是否存在尚未结束的取消事务。
export function hasChatCancellation(sessionKey: string): boolean { return Boolean(readIntent(chatStorageKey('cancellation', sessionKey))) }
// 已知连接优先绑定其运行；新 Chat 的 initial 前只绑定本次 requestId，不借用旧卡的 activeRun。
export function requestChatCancellation(sessionKey: string, observedRunId?: string): void {
  const key = chatStorageKey('cancellation', sessionKey)
  if (readIntent(key)) return
  const pending = readPendingChatSubmission(sessionKey)
  const runId = observedRunId || (pending ? pending.acceptedRunId || '' : readActiveChatRunPointer(sessionKey)?.runId || '')
  const requestId = !observedRunId || pending?.acceptedRunId === observedRunId ? pending?.payload.requestId || '' : ''
  if (runId || requestId) {
    const intent = { operationId: createUuid(), runId, requestId, accepted: false, attempted: false }
    intents.set(key, intent)
    writeChatCancellationState(sessionKey, { operationId: intent.operationId, runId, requestId, status: 'cancelling' })
  }
}
// 终态只清理原运行或尚未绑定 runId 的同一请求，旧事件不能清除新事务。
export function clearChatCancellation(sessionKey: string, runId?: string, requestId?: string): void {
  const key = chatStorageKey('cancellation', sessionKey)
  const intent = readIntent(key)
  if (runId && intent?.runId !== runId && !(!intent?.runId && requestId && intent?.requestId === requestId)) return
  if (!runId && requestId && intent?.requestId !== requestId) return
  intents.delete(key)
}
// 返回是否确认取消成功。首帧前只关闭浏览器连接，保留请求身份并由恢复入口核对会话。
export async function cancelChatSession(input: { sessionKey: string; runId?: string; control?: MuseCanvasRunControl; retry?: boolean }): Promise<boolean> {
  const identity = chatStorageKey('control-lock', input.sessionKey)
  const observedRunId = input.control?.runId() || input.runId
  const currentRunId = readActiveChatRunPointer(input.sessionKey)?.runId
  if (observedRunId && currentRunId && observedRunId !== currentRunId) throw new Error('运行已在其他窗口变化，请核对最新状态后再停止')
  // 在等待跨窗口锁之前关闭本轮消费入口，已经排队的异步回调也会看到取消状态。
  requestChatCancellation(input.sessionKey, observedRunId)
  const key = chatStorageKey('cancellation', input.sessionKey)
  const intent = readIntent(key)
  if (intent && input.retry !== false) writeChatCancellationState(input.sessionKey, {
    operationId: intent.operationId, runId: intent.runId, requestId: intent.requestId, status: intent.accepted ? 'cancelled' : 'cancelling',
  })
  try {
    // 服务端可能已经受理。先清掉本次操作意图，避免恢复后误取消另一轮。
    if (intent && !intent.runId && input.control?.cancelPendingRequest?.(intent.requestId)) {
      clearChatCancellation(input.sessionKey, undefined, intent.requestId)
      writeChatCancellationState(input.sessionKey, { operationId: intent.operationId, runId: '', requestId: intent.requestId, status: 'cancel-unknown' })
      return false
    }
    return await withChatWindowLock(identity, async () => {
      if (identity !== chatStorageKey('control-lock', input.sessionKey)) return false
      return cancelLocked(input)
    })
  } catch (error) {
    const current = readIntent(key)
    if (intent && current?.operationId === intent.operationId && identity === chatStorageKey('control-lock', input.sessionKey)) {
      writeChatCancellationState(input.sessionKey, { operationId: current.operationId, runId: current.runId,
        requestId: current.requestId, status: 'failed', error: error instanceof Error ? error.message : '取消失败，请重试' })
    }
    throw error
  } finally {
    if (input.retry !== false && identity === chatStorageKey('control-lock', input.sessionKey)) notifyChatCommand(input.sessionKey)
  }
}

// 在跨窗口锁内核对连接或调用方明确指定的运行，旧目标不能清理或停止另一轮的取消事务。
async function cancelLocked(input: { sessionKey: string; runId?: string; control?: MuseCanvasRunControl; retry?: boolean }): Promise<boolean> {
  const observedRunId = input.control?.runId()
  const currentRunId = readActiveChatRunPointer(input.sessionKey)?.runId
  // 旧窗口尚未处理新运行通知时，停止按钮不能把新运行当作原目标。
  const expectedRunId = input.runId || observedRunId
  if (currentRunId && expectedRunId && expectedRunId !== currentRunId) throw new Error('运行已在其他窗口变化，请核对最新状态后再停止')
  if (input.runId && observedRunId && input.runId !== observedRunId) throw new Error('连接已变化，请核对最新状态后再停止')
  requestChatCancellation(input.sessionKey, observedRunId || input.runId)
  const key = chatStorageKey('cancellation', input.sessionKey)
  let intent = readIntent(key)
  if (!intent) return false
  const operationId = intent.operationId
  // 事务身份与用户作用域同时匹配才允许发送或回写；已被终态清理的事务不复活。
  const isCurrent = () => key === chatStorageKey('cancellation', input.sessionKey) && readIntent(key)?.operationId === operationId
  if (intent.runId && input.runId && input.runId !== intent.runId) { clearChatCancellation(input.sessionKey, intent.runId); return false }
  if (intent.accepted) return true
  if (input.retry === false && intent.attempted) return false
  if (!intent.runId && input.control) {
    const runId = input.control.runId()
    if (runId) intent = { ...intent, runId }
  }
  const pointer = readActiveChatRunPointer(input.sessionKey)
  if (!intent.runId && pointer?.requestId && pointer.requestId === intent.requestId) {
    intent = { ...intent, runId: pointer.runId }
  }
  if (!intent.runId) throw new Error('原请求是否受理尚不明确，不能中断其他运行')
  if (!isCurrent()) return false
  if (input.runId && input.runId !== intent.runId) { clearChatCancellation(input.sessionKey); return false }
  intent = { ...intent, attempted: true }
  intents.set(key, intent)
  writeChatCancellationState(input.sessionKey, { operationId, runId: intent.runId, requestId: intent.requestId, status: 'cancelling' })
  const { aborted } = await abortAgentsChatRun({ sessionId: input.sessionKey, runId: intent.runId })
  if (!isCurrent()) return false
  if (!aborted) throw new Error('服务端未确认取消，请重试取消')
  intents.set(key, { ...intent, accepted: true })
  // HTTP 业务成功即结束原轮；保留独立回执，不能清除另一轮的指针或输入锁。
  const active = readActiveChatRunPointer(input.sessionKey)
  const pending = readPendingChatSubmission(input.sessionKey)
  const ownsInput = (!active || active.runId === intent.runId) && (!pending || pending.payload.requestId === intent.requestId)
  clearActiveChatRunPointer(input.sessionKey, intent.runId)
  if (intent.requestId) clearPendingChatSubmission(input.sessionKey, intent.requestId)
  const live = useLiveChatRunStore.getState().runsBySessionKey[input.sessionKey]
  if (ownsInput && (!live || live.runId === intent.runId || Boolean(intent.requestId && live.requestId === intent.requestId))) {
    useLiveChatRunStore.getState().endRun(input.sessionKey, 'cancelled')
    useAiChatRuntimeStore.getState().setRunning(input.sessionKey, false)
  }
  writeChatCancellationState(input.sessionKey, { operationId, runId: intent.runId, requestId: intent.requestId, status: 'cancelled' })
  clearCancelledChatPlaceholders(input.sessionKey, intent.runId)
  clearChatCancellation(input.sessionKey, intent.runId, intent.requestId)
  return true
}
