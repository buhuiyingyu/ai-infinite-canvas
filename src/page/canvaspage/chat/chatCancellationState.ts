// 仅在当前页面内协调取消请求和即时提示；任务状态及刷新恢复以接口为准。
import { useMemo, useSyncExternalStore } from 'react'
import { chatStorageKey } from './chatStorage'

export type ChatCancellationState = {
  operationId: string
  runId: string
  requestId: string
  status: 'cancelling' | 'cancelled' | 'failed' | 'cancel-unknown'
  error?: string
  // 仅复制接口确认仍在运行的原 runId，用于展示继续执行；不是持久化任务状态。
  resumedRunId?: string
}
const listeners = new Set<() => void>()
const recordsBySession = new Map<string, ChatCancellationState[]>()

// 只读当前身份下的内存反馈；旧 run-cancellations 本地存储不再读取或迁移。
export function readChatCancellations(sessionKey: string): ChatCancellationState[] {
  return recordsBySession.get(chatStorageKey('run-cancellations', sessionKey)) ?? []
}

// 请求身份只用于 initial 前后绑定同一轮，不能用会话最近一次取消代替目标身份。
export function findChatCancellation(sessionKey: string, runId?: string, requestId?: string): ChatCancellationState | undefined {
  return readChatCancellations(sessionKey).find(record => Boolean(runId && record.runId === runId)
    || Boolean(requestId && record.requestId === requestId))
}

// 接口已确认恢复的失败仅作提示，不能继续屏蔽消息、卡片、连接或 Job。
export function isChatCancellationBlocking(record?: ChatCancellationState): boolean {
  return Boolean(record && !(record.status === 'failed' && record.runId && record.resumedRunId === record.runId))
}

// 调度入口只读取仍需暂停的操作；展示入口继续读取完整回执。
export function findBlockingChatCancellation(sessionKey: string, runId?: string, requestId?: string): ChatCancellationState | undefined {
  const record = findChatCancellation(sessionKey, runId, requestId)
  return isChatCancellationBlocking(record) ? record : undefined
}

// 同步通知原轮请求停止；反馈不进入存储、服务端消息或节点，不用本地计时器推导结果。
export function writeChatCancellationState(sessionKey: string, record: ChatCancellationState): void {
  const records = readChatCancellations(sessionKey)
  const next = [...records.filter(value => value.operationId !== record.operationId
    && !(record.runId && value.runId === record.runId) && !(record.requestId && value.requestId === record.requestId)),
  record]
  recordsBySession.set(chatStorageKey('run-cancellations', sessionKey), next)
  listeners.forEach(listener => listener())
}

// 接口核对完成后移除查询开始时的反馈；操作 ID 防止迟到查询清除用户新点的取消。
export function clearChatCancellationStates(sessionKey: string, operationIds?: string[]): void {
  const key = chatStorageKey('run-cancellations', sessionKey)
  const records = readChatCancellations(sessionKey)
  const next = operationIds ? records.filter(record => !operationIds.includes(record.operationId)) : []
  if (records.length === next.length) return
  if (next.length) recordsBySession.set(key, next)
  else recordsBySession.delete(key)
  listeners.forEach(listener => listener())
}

// 取消反馈只在同页传播；其他窗口通过原有命令通知重新读取服务端事实。
export function subscribeChatCancellations(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

// 使用稳定快照订阅当前操作，不从浏览器存储恢复成功、失败或等待状态。
export function useChatCancellations(sessionKey: string): ChatCancellationState[] {
  const snapshot = useSyncExternalStore(subscribeChatCancellations,
    () => JSON.stringify(readChatCancellations(sessionKey)), () => '[]')
  return useMemo(() => JSON.parse(snapshot) as ChatCancellationState[], [snapshot])
}
