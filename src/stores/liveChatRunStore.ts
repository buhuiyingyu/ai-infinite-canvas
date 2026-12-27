// 按会话维护聊天连接身份和运行状态；消息与工具展示由消息 parts 承担。
import { create } from 'zustand'
import type { MuseStreamEvent } from '@/api/museChatProtocol'
type LiveChatRunStatus = 'running' | 'failed' | 'cancelled' | 'ended'

export type LiveChatRunRecord = {
  runId: string
  status: LiveChatRunStatus
  sessionKey: string
  requestId: string
  userMessageId: string
}

type StartLiveChatRunInput = {
  runId: string
  sessionKey?: string
  userMessageId?: string
}

type LiveChatRunStore = {
  runsBySessionKey: Record<string, LiveChatRunRecord>
  startRun: (input: StartLiveChatRunInput) => void
  recordEvent: (sessionKey: string, event: Extract<MuseStreamEvent, { event: 'initial' }>) => void
  failRun: (sessionKey: string) => void
  clearRun: (sessionKey?: string) => void
  endRun: (sessionKey: string, reason: 'cancelled' | 'ended') => void
}

// 优先使用会话键，未提供时沿用运行身份作为键。
function resolveSessionStoreKey(input: { sessionKey?: string | null; runId?: string | null }): string {
  const sessionKey = typeof input.sessionKey === 'string' ? input.sessionKey.trim() : ''
  if (sessionKey) return sessionKey
  const runId = typeof input.runId === 'string' ? input.runId.trim() : ''
  return runId
}

// 归一化来自事件或调用方的字符串身份。
function trimString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

// 按会话键更新当前运行，不依赖每条连接重新计数的 SSE 序号。
function mutateSessionRun(
  state: LiveChatRunStore,
  sessionKey: string,
  updater: (run: LiveChatRunRecord) => LiveChatRunRecord,
): Partial<LiveChatRunStore> {
  const key = trimString(sessionKey)
  if (!key) return {}
  const existing = state.runsBySessionKey[key]
  if (!existing) return {}
  const next = updater(existing)
  const runsBySessionKey =
    next === existing
      ? state.runsBySessionKey
      : { ...state.runsBySessionKey, [key]: next }
  return {
    runsBySessionKey,
  }
}

// 维护运行身份和终态，不复制消息、工具、待办或思考轨迹。
export const useLiveChatRunStore = create<LiveChatRunStore>((set) => ({
  runsBySessionKey: {},
  // 建立本地运行态；initial 前以请求消息身份区分提交，终态不能阻止后续运行初始化。
  startRun: (input) =>
    set((state) => {
      const storeKey = resolveSessionStoreKey({
        sessionKey: input.sessionKey,
        runId: input.runId,
      })
      if (!storeKey) return state
      const runId = trimString(input.runId)
      const existing = state.runsBySessionKey[storeKey]
      const samePending = !runId && !existing?.runId && Boolean(input.userMessageId)
        && existing?.userMessageId === input.userMessageId
      if (existing?.status === 'running' && ((runId && existing.runId === runId) || samePending)) {
        // 仅保留同一次正在运行的记录；空 runId 本身不是身份。
        return state
      }
      const next: LiveChatRunRecord = {
        runId,
        status: 'running',
        sessionKey: trimString(input.sessionKey),
        requestId: '',
        userMessageId: trimString(input.userMessageId),
      }
      return {
        runsBySessionKey: { ...state.runsBySessionKey, [storeKey]: next },
      }
    }),
  // initial 绑定服务端运行和请求身份，消息片段与思考事件不写入运行 Store。
  recordEvent: (sessionKey, event) =>
    set((state) =>
      mutateSessionRun(state, sessionKey, (run) => {
        const serverRunId = trimString(event.data.run_id)
        return {
          ...run,
          runId: serverRunId || run.runId,
          requestId: trimString(event.data.request_id),
          userMessageId: trimString(event.data.run_id),
        }
      }),
    ),
  // 标记连接失败；消息错误与现有通知继续展示正文，不改变生成任务。
  failRun: (sessionKey) =>
    set((state) =>
      mutateSessionRun(state, sessionKey, (run) => {
        if (run.status === 'failed') return run
        return {
          ...run,
          status: 'failed',
        }
      }),
    ),
  // 历史空闲或取消不伪造成功，也不改写已提交媒体的状态。
  endRun: (sessionKey, reason) => set(state => mutateSessionRun(state, sessionKey, run => ({
    ...run, status: run.status === 'running' ? reason : run.status,
  }))),
  // 清理指定会话；未提供有效键时清空全部内存记录。
  clearRun: (sessionKey) =>
    set((state) => {
      const key = trimString(sessionKey)
      if (!key) return { runsBySessionKey: {} }
      if (!(key in state.runsBySessionKey)) return state
      const { [key]: _drop, ...rest } = state.runsBySessionKey
      return {
        runsBySessionKey: rest,
      }
    }),
}))

// 按会话键读取当前运行，未知会话返回 null。
export function readLiveChatRunBySessionKey(sessionKey: string): LiveChatRunRecord | null {
  const key = trimString(sessionKey)
  if (!key) return null
  return useLiveChatRunStore.getState().runsBySessionKey[key] ?? null
}
