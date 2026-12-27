// 独立核对 409 指定运行，不占用当前活动运行槽位，也不把离散结果混进分页历史。
import React from 'react'
import { agentsChatRunEventsStream } from '@/api/chat'
import type { ChatMessage } from '@/stores/chatRuntimeStore'
import type { PendingChatSubmission } from './chatRunRecovery'
import { chatStorageKey } from './chatStorage'
import { applyMusePartEvent, mergeMuseSnapshot } from './museMessageParts'
import { reconcileChatJobs } from './chatJobs'
import { findBlockingChatCancellation, subscribeChatCancellations } from './chatCancellationState'
import type { MuseStreamEvent } from '@/api/museChatProtocol'

type Result = { identity: string; loading: boolean; finished: boolean; messages: ChatMessage[]; error: string }
const empty: Result = { identity: '', loading: false, finished: false, messages: [], error: '' }

// 指定轮次独立恢复，审核早到时暂存至可信 Job 就绪；取消仅停止当前原轮。
export function useChatConflictRun(input: {
  tabId: string; sessionId: string; projectId: string; flowId: string
  pending: PendingChatSubmission | null; activeRunId?: string
}) {
  const runId = input.pending?.conflictRunId ?? ''
  const scope = chatStorageKey('scope', input.projectId, input.flowId)
  const identity = JSON.stringify([scope, input.sessionId, input.pending?.payload.requestId, runId])
  const [result, setResult] = React.useState<Result>(empty)
  const [attempt, setAttempt] = React.useState(0)
  const active = runId === input.activeRunId
  React.useEffect(() => {
    if (!runId || active || findBlockingChatCancellation(input.sessionId, runId)) return
    const controller = new AbortController()
    const context = { origin: 'restore' as const, tabId: input.tabId, sessionKey: input.sessionId, canvasProjectId: input.projectId, canvasFlowId: input.flowId }
    let stop: (() => void) | undefined
    let finished = false
    // 在连接回调中归并后再发布不可变快照，避免 React 重放更新器时重复消费缓冲。
    let connectionMessages: ChatMessage[] = []
    const pendingAudits: Extract<MuseStreamEvent, { event: 'media.asset_audit' }>[] = []
    // 不把尚未绑定的审核丢弃；快照和媒体到达后复用实时归并规则。
    const flushAudits = (source: ChatMessage[]): ChatMessage[] => {
      let messages = source
      for (let index = 0; index < pendingAudits.length;) {
        const next = applyMusePartEvent(messages, pendingAudits[index])
        if (!next) { index++; continue }
        messages = next
        pendingAudits.splice(index, 1)
      }
      return messages
    }
    // 在每个异步写入点核对用户身份，避免登出后迟到事件落图。
    const isCurrent = () => !controller.signal.aborted && !findBlockingChatCancellation(input.sessionId, runId)
      && scope === chatStorageKey('scope', input.projectId, input.flowId)
    const unsubscribeCancellation = subscribeChatCancellations(() => {
      if (findBlockingChatCancellation(input.sessionId, runId)) {
        controller.abort(); stop?.()
        setResult(current => ({ ...current, loading: false }))
      }
    })
    // 断线保留已经读到的完整消息，等待用户重试，不循环建立连接。
    const fail = (error: Error) => {
      if (isCurrent() && !finished) setResult(current => ({ ...current, loading: false, error: error.message }))
      controller.abort(); stop?.()
    }
    setResult({ ...empty, identity, loading: true })
    void agentsChatRunEventsStream({ sessionId: input.sessionId, runId }, {
      onEvent: event => {
        if (!isCurrent() || finished) return
        if (event.event === 'initial') {
          if (event.data.run_id !== runId) fail(new Error('指定轮次的接续身份不一致'))
        } else if (event.event === 'message.created' || event.event === 'message.resumed' || event.event === 'message.snapshot') {
          const { message_id, index } = event.data
          const previous = connectionMessages.find(message => message.id === message_id)
            ?? { id: message_id, runId, role: 'assistant' as const, index, ts: '', content: '', parts: [] }
          const message = event.event === 'message.snapshot' ? mergeMuseSnapshot({ ...previous, messageStatus: event.data.status }, event.data.parts) : previous
          reconcileChatJobs([message], context)
          const messages = flushAudits([...connectionMessages.filter(item => item.id !== message_id), message].sort((a, b) => (a.index ?? 0) - (b.index ?? 0)))
          connectionMessages = messages
          setResult(current => ({ ...current, messages }))
        } else if (event.event === 'error') {
          setResult(current => ({ ...current, error: event.data.message }))
        } else if (event.event === 'done') {
          finished = true
          setResult(current => ({ ...current, loading: false, finished: true }))
          controller.abort(); stop?.()
        } else if (!event.event.startsWith('message.')) {
          if (event.event === 'media.asset_audit') pendingAudits.push(event)
          const messages = flushAudits(event.event === 'media.asset_audit' ? connectionMessages
            : applyMusePartEvent(connectionMessages, event as import('./museMessageParts').PartEvent) ?? connectionMessages)
          connectionMessages = messages
          if (event.event !== 'media.asset_audit') reconcileChatJobs(messages, context)
          setResult(current => ({ ...current, messages }))
        }
      },
      onError: fail,
    }, controller.signal).then(detach => {
      stop = detach
      if (controller.signal.aborted) detach()
    }).catch(fail)
    return () => { unsubscribeCancellation(); controller.abort(); stop?.() }
  }, [identity, active, attempt])
  // 只重读指定运行，不发出 POST，也不更换原请求 UUID。
  const retry = () => setAttempt(value => value + 1)
  return { ...(result.identity === identity ? result : empty), runId, active, retry }
}
