// 协调三卡事件流、消息生命周期和连接恢复；卡片与 Job 始终按原消息身份归位。
import type { MuseAssetAuditPart, MusePart, MuseGenerationChecklist } from '@/api/museChatProtocol'
import { syncChatAssetAuditCanvas } from './chatAssetAuditCanvas'
import { materializeChatReferenceNodes } from './chatReferencePreparation'
import { readPendingChatSubmission, acceptChatSubmission, clearActiveChatRunPointer, writeActiveChatRunPointer, readActiveChatRunPointer } from './chatRunRecovery'
import { chatStorageKey } from './chatStorage'
import { chatConnectionPhase, chatReconnectDelays, scheduleChatStream, setChatConnection } from './chatConnection'
import { withChatWindowLock } from './chatWindowSync'
import { cancelChatSession, clearChatCancellation } from './chatCancellation'
import { resolveCanvasFocusBatch, type CanvasNodeInsertion } from '../canvasNodeFocus'
import type { ChatRuntimeErrorSource } from './chatErrorPresentation'
import { agentsChatRunEventsStream } from '@/api/chat'
import { clearChatCancellationStates, findBlockingChatCancellation, findChatCancellation, subscribeChatCancellations } from './chatCancellationState'
import { updateChatSubmissionMessage } from './chatSubmissionState'
import type { MuseCanvasActiveRun, MuseCanvasHistoryPage, MuseCanvasStreamEvent } from '@/api/museCanvasTypes'
import { readMusePartJobs, type MuseCanvasMessage } from './museCanvasAdapter'
import { applyMusePartEvent, mergeMuseSnapshot, protectChecklistVersions, type PartEvent } from './museMessageParts'
import { formatAgentsStreamErrorMessage } from './agentsStreamError'
import { isMuseCanvasTempMessageId } from './chatMessageState'
import type { ChatMessage } from '@/stores/chatRuntimeStore'
import { readLiveChatRunBySessionKey, useLiveChatRunStore } from '@/stores/liveChatRunStore'
import type { CanvasJobReceipt, CanvasJobScope } from '../runner/canvasJobs'

type StreamHandlers = {
  onOpen?: () => void
  onEvent: (event: MuseCanvasStreamEvent) => void
  onError?: (error: Error) => void
}

export type MuseCanvasStreamOpener = (handlers: StreamHandlers, signal: AbortSignal) => Promise<() => void>

export type MuseCanvasRunControl = {
  ready: Promise<void>
  runId: () => string
  // 只中止身份匹配、尚未取得 runId 的原始 chat；返回是否已完成本地取消，不代表后台终态。
  cancelPendingRequest?: (requestId: string) => boolean
  // 只断开本地连接（关闭标签页），不改气泡。
  detach: () => void
  // 中断结果不确定时核对后端运行，不伪造取消。
  forceAbort: () => void
  // initial 前取消本地请求，受理后才调用后台取消；失败按接口恢复原目标。
  abortWhenReady: () => void
}

export type ChatRecoveryReason = 'initial-load' | 'state-changed' | 'stream-ended' | 'command-uncertain' | 'reconnect-failed' | 'online' | 'retry'

export type MuseCanvasRunDeps = {
  // 仅在受理后的本地落图及事务转换成功时通知输入清理；失败仍继续消费已受理运行。
  onAccepted?: (tabId: string) => void
  onHistoryPage?: (tabId: string, page: { nextCursor: string | null; hasMore: boolean }, messages: ChatMessage[], liveRunId?: string) => void
  onRuntimeError?: (tabId: string, source: ChatRuntimeErrorSource, message: string) => void
  setMessages: (updater: (prev: ChatMessage[]) => ChatMessage[], tabId: string) => void
  setRunning: (tabId: string, running: boolean) => void
  registerControl: (tabId: string, control: MuseCanvasRunControl | null, expected?: MuseCanvasRunControl) => void
  onParts?: (parts: MusePart[], context: CanvasNodeInsertion & { sessionKey: string }) => void
  onJob?: (payload: CanvasJobReceipt | readonly CanvasJobReceipt[], ctx: { tabId: string; sessionKey: string } & CanvasJobScope) => void
  reloadHistory?: (tabId: string, options?: { attach: boolean } | ChatRecoveryReason) => Promise<MuseCanvasHistoryPage | null> | void
}

export type MuseCanvasTurnInput = {
  insertion?: CanvasNodeInsertion
  requestId?: string
  isCurrent?: () => boolean
  tabId: string
  sessionKey: string
  runId: string
  userMessageId: string
  assistantMessageId: string
  open: MuseCanvasStreamOpener
  // 发送时的用户气泡（initial 前被历史合并跳过时用来补回）。
  userMessage?: ChatMessage
  canvasProjectId?: string
  canvasFlowId?: string
  reconnects?: number
  resuming?: boolean
  // 仅在同页断线重试间传递；刷新接回从空游标开始。
  recoveryState?: MuseCanvasRecoveryState
}

type MuseCanvasSegment = { messageId: string; index: number }
type MuseCanvasRecoveryState = {
  segment?: MuseCanvasSegment
  completed?: MuseCanvasSegment
  pendingEvents?: PartEvent[]
  knownChecklists?: Set<string>
  pendingChecklists?: Set<string>
}

// 清单来源按公开片段身份区分；连接恢复本身不能证明卡片是历史或实时新增。
function checklistStreamKey(card: Omit<MuseGenerationChecklist, 'type'>): string {
  return JSON.stringify([card.message_id, card.part_index, card.checklist_id, card.version])
}

// 生成聊天气泡使用的本地时分时间。
function formatTime(): string {
  return new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })
}

// 将流事件中的未知字段收窄为去除首尾空白的字符串。
function trim(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

// 按消息 id 更新单个气泡，未命中时保持原数组引用。
function patchMessage(messages: ChatMessage[], id: string, updater: (message: ChatMessage) => ChatMessage): ChatMessage[] {
  let changed = false
  const next = messages.map((message) => {
    if (message.id !== id) return message
    changed = true
    return updater(message)
  })
  return changed ? next : messages
}

// 创建正在接收 muse_canvas 分段内容的助手气泡。
function newAssistantBubble(id: string, userId: string, index: number): MuseCanvasMessage {
  return { id, runId: userId, index, role: 'assistant', ts: formatTime(), content: '', phase: 'thinking', parts: [] }
}

// 按本轮序号插入缺失段；历史可能只有后面的段，不能简单追加在其后。
function placeBubble(messages: ChatMessage[], bubble: ChatMessage, userId: string, index: number): ChatMessage[] {
  if (messages.some((message) => message.id === bubble.id)) return patchMessage(messages, bubble.id, () => bubble)
  const start = messages.findIndex((message) => message.id === userId) + 1
  const nextUser = messages.findIndex((message, position) => position >= start && message.role === 'user')
  const end = nextUser < 0 ? messages.length : nextUser
  const position = Math.min(start + Math.max(0, index - 1), end)
  return [...messages.slice(0, position), bubble, ...messages.slice(position)]
}

// 把气泡设为当前正在写的段：已有历史就复用，没有则按本轮序号插入。
function openBubble(messages: ChatMessage[], id: string, userId: string, index: number): ChatMessage[] {
  if (!messages.some((message) => message.id === id)) return placeBubble(messages, newAssistantBubble(id, userId, index), userId, index)
  return patchMessage(messages, id, (message) => ({
    ...message, runId: message.runId ?? userId, index, phase: 'thinking', messageStatus: 'in_progress',
    waiting: false,
  }))
}

// 把本地占位气泡换成服务端 id；历史已包含真消息时移除占位，避免重复。
export function rekeyMuseCanvasBubble(messages: ChatMessage[], tempId: string, realId: string, userMessage?: ChatMessage): ChatMessage[] {
  if (!realId) return messages
  if (messages.some((message) => message.id === realId)) {
    return tempId === realId ? messages : messages.filter((message) => message.id !== tempId)
  }
  if (!messages.some((message) => message.id === tempId) && userMessage) {
    return [...messages, { ...userMessage, id: realId }]
  }
  return patchMessage(messages, tempId, (message) => ({
    ...message, id: realId,
  }))
}

// 消费原轮事件，重连延续消息游标、审核缓冲和已见清单。首帧前停止只确认本地断流。
export function runMuseCanvasTurn(deps: MuseCanvasRunDeps, input: MuseCanvasTurnInput): Promise<void> {
  const { tabId, sessionKey } = input
  // 只共享批次身份。清单和 Job 在各自同步落图后即可聚焦，不能用整轮连接包住新增批次。
  const mediaContext = { ...input.insertion, showAll: true, focusBatch: resolveCanvasFocusBatch(input.insertion),
    tabId, sessionKey, origin: input.resuming ? 'restore' as const : 'create' as const, canvasProjectId: input.canvasProjectId, canvasFlowId: input.canvasFlowId }
  // 始终读取 Zustand 最新快照，避免异步事件处理闭包持有旧状态。
  const live = () => useLiveChatRunStore.getState()
  let runId = input.runId
  let userId = input.userMessageId
  let currentId = input.assistantMessageId
  const controller = new AbortController()
  let resolveReady!: () => void
  const ready = new Promise<void>(resolve => { resolveReady = resolve })
  if (runId && !isMuseCanvasTempMessageId(runId)) resolveReady()
  const recovery = input.recoveryState ?? {}
  // 仅缓存暂未找到所属消息的事件，完整 message 到达后以服务端快照为准。
  const pendingEvents = recovery.pendingEvents ??= []
  const knownChecklists = recovery.knownChecklists ??= new Set<string>()
  const pendingChecklists = recovery.pendingChecklists ??= new Set<string>()
  let firstSegment = true
  let errorText = ''
  let settled = false
  let stop: (() => void) | null = null
  let abortRequested = false
  let unsubscribeCancellation: (() => void) | undefined
  let control!: MuseCanvasRunControl
  const submissionAtStart = input.requestId ?? readPendingChatSubmission(sessionKey)?.payload.requestId

  // 作用域和当前请求共同隔离迟到事件；旧连接不能写入同会话新一轮。
  const ownsRun = () => {
    if (input.isCurrent && !input.isCurrent()) return false
    const pending = readPendingChatSubmission(sessionKey)
    // 接续流没有 requestId；已有旧记录不妨碍它收尾，之后出现的新提交才使旧流失效。
    if (pending && pending.payload.requestId !== submissionAtStart) return false
    const pointer = readActiveChatRunPointer(sessionKey)
    if (!pending && runId && pointer && pointer.runId !== runId) return false
    const current = readLiveChatRunBySessionKey(sessionKey)
    if (!current) return true
    return input.requestId ? current.requestId === input.requestId || (!current.runId && current.userMessageId === input.userMessageId)
      : current.runId === runId
  }

  // 将当前轮次的消息更新固定写入发起时的标签页。
  const setMessages = (updater: (prev: ChatMessage[]) => ChatMessage[]) => deps.setMessages(updater, tabId)
  // 先记录已展示的清单；续接流重复发送这些卡片时不能重新创建已删除节点。
  setMessages(messages => {
    for (const message of messages) for (const part of message.parts ?? []) {
      if (part.type === 'card.generation_checklist') knownChecklists.add(checklistStreamKey(part))
    }
    return messages
  })
  // 游标只向后推进，重放较早分段不能覆盖已经确认完整的更晚消息。
  const markCompleted = (segment: MuseCanvasSegment) => {
    if (!recovery.completed || segment.index > recovery.completed.index) recovery.completed = segment
  }
  // 只有首次匹配受理回执才能处理待落图素材；历史续接也需先核对原请求。
  const persistPointer = (accepted = false, requestId = input.requestId): boolean => {
    if (!requestId || !runId || isMuseCanvasTempMessageId(runId) || (input.isCurrent && !input.isCurrent())) return false
    const pointer = { sessionKey, runId, requestId, userMessageId: userId, assistantMessageId: currentId,
      canvasProjectId: input.canvasProjectId, canvasFlowId: input.canvasFlowId, updatedAt: Date.now() }
    if (accepted) {
      // 当前会话或断线恢复收到同一请求的受理回执，才把已准备的素材放入原画布。
      const pending = readPendingChatSubmission(sessionKey)
      if (pending?.payload.requestId === pointer.requestId && pending.referenceNodes.length) {
        // 先记录受理身份；本地落图失败保留原事务，不能当作 Chat 未受理而重新新建轮次。
        writeActiveChatRunPointer(pointer)
        try { materializeChatReferenceNodes(pending, mediaContext) }
        catch (error) {
          deps.onRuntimeError?.(tabId, 'recoveryError', error instanceof Error ? error.message : '素材落图失败')
          return false
        }
      }
    }
    const saved = accepted ? acceptChatSubmission(pointer) : writeActiveChatRunPointer(pointer)
    // 保存失败仍提示风险；成功无需清空一份独立错误状态。
    if (!saved) {
      deps.onRuntimeError?.(tabId, 'recoveryError', '恢复记录尚未保存到浏览器，刷新可能丢失，请重试保存')
    }
    return saved
  }
  deps.setRunning(tabId, true)

  return new Promise<void>((resolve, reject) => {
    // 释放本地流、取消订阅和控制柄，但由调用方决定何时解除运行锁。
    const release = () => {
      settled = true
      controller.abort()
      resolveReady()
      unsubscribeCancellation?.()
      stop?.()
      stop = null
      deps.registerControl(tabId, null, control)
    }

    // done 或业务取消成功结束本轮加载与连接提示，不改写公开消息及节点状态。
    const settle = (reason: 'finished' | 'awaiting_user' | 'aborted' | 'error', notice?: string) => {
      if (settled) return
      release()
      setChatConnection(tabId)
      setMessages(prev => prev.map(message => message.runId !== runId || message.role !== 'assistant' ? message : {
        ...message,
        ...(reason === 'error' ? { error: errorText } : {}), ...(notice ? { notice } : {}),
      }))
      live().endRun(sessionKey, reason === 'aborted' ? 'cancelled' : 'ended')
      const feedback = findChatCancellation(sessionKey, runId)
      if (feedback?.resumedRunId === runId) clearChatCancellationStates(sessionKey, [feedback.operationId])
      // 刷新接回同样清理原运行；观察者使用短锁，原提交已持锁时不再次申请同名锁。
      const finishRecovery = () => {
        if (!ownsRun()) return
        if (input.requestId || input.isCurrent) {
          const pointer = readActiveChatRunPointer(sessionKey)
          if (runId && (!pointer || pointer.runId === runId) && reason !== 'awaiting_user') clearActiveChatRunPointer(sessionKey, runId)
          clearChatCancellation(sessionKey, runId, input.requestId)
        }
        deps.setRunning(tabId, false)
      }
      if (input.isCurrent && !input.requestId) {
        void withChatWindowLock(chatStorageKey('submit-lock', sessionKey), finishRecovery, true)
          .catch(error => deps.onRuntimeError?.(tabId, 'recoveryError', error instanceof Error ? error.message : '运行结束状态保存失败'))
          .finally(resolve)
      } else { finishRecovery(); resolve() }
    }

    // 取消立即撤销订阅及联网等待，后续运行与输入状态由接口核对。
    const applyCancellation = () => {
      if (settled || !ownsRun()) return
      const cancellation = findBlockingChatCancellation(sessionKey, runId, input.requestId)
      if (!cancellation) return
      abortRequested = true
      setChatConnection(tabId)
      if (cancellation.status === 'cancelled') { settle('aborted'); return }
      controller.abort()
      stop?.()
      stop = null
      if (!runId || cancellation.status === 'failed') { release(); resolve() }
    }

    let connectedAt = 0
    // 已知运行的 events 可能先只返回心跳。确认响应是事件流即可撤掉连接提示，无需等待首段正文。
    const connected = () => {
      if (connectedAt || settled || controller.signal.aborted || !ownsRun()) return
      connectedAt = Date.now()
      setChatConnection(tabId)
    }
    // 稳定订阅后的新断线及明确离线重新计数。仅收到 initial 就断流仍受次数上限保护。
    const onDisconnect = (error: Error, offline = !navigator.onLine) => {
      if (settled || !ownsRun() || abortRequested) return
      const status = (error as Error & { status?: number }).status
      const reconnects = offline || (connectedAt && Date.now() - connectedAt >= 60000) ? 0 : input.reconnects ?? 0
      if (!runId || [403, 404].includes(status ?? 0) || reconnects >= chatReconnectDelays.length) {
        release()
        if (!runId && input.requestId) setMessages(messages => updateChatSubmissionMessage(messages, input.requestId!, 'uncertain'))
        setChatConnection(tabId, offline ? 'offline' : 'syncing')
        void deps.reloadHistory?.(tabId, !runId ? 'command-uncertain' : 'reconnect-failed')
        resolve()
        return
      }
      release()
      void runMuseCanvasTurn(deps, {
        ...input, insertion: mediaContext, runId, userMessageId: userId, assistantMessageId: currentId,
        reconnects: reconnects + 1, resuming: true, recoveryState: recovery,
        open: (handlers, signal) => agentsChatRunEventsStream({ sessionId: sessionKey, runId, managedRetry: true, ...(recovery.completed ? { afterMessageId: recovery.completed.messageId } : {}) }, handlers, signal),
      }).then(resolve, reject)
    }

    const newMediaJobs = new Set<string>()
    // 公开片段可能早于来源消息或可信 Job；审核沿用缓冲队列，取消的原轮不接纳迟到审核。
    const flushParts = (snapshot: MusePart[] = []) => {
      const audits: Omit<MuseAssetAuditPart, 'type'>[] = snapshot.filter(part => part.type === 'media.asset_audit')
      setMessages(previous => {
        let messages = previous
        for (let index = 0; index < pendingEvents.length;) {
          const event = pendingEvents[index]
          if (event.event === 'media.asset_audit') {
            const owner = messages.find(message => message.id === event.data.message_id)
            if (owner && findBlockingChatCancellation(sessionKey, owner.runId)) { pendingEvents.splice(index, 1); continue }
          }
          const next = applyMusePartEvent(messages, event)
          if (!next) { index += 1; continue }
          if (event.event === 'media.asset_audit' && next !== messages) audits.push(event.data)
          // 快照和已见 Job 仍按恢复处理；清单的正式节点由清单自身报告新增。
          if (input.resuming && event.event === 'media.submitted' && !event.data.checklist_id
            && !messages.some(message => message.parts?.some(part => part.type === 'media' && part.job_id === event.data.job_id))) {
            newMediaJobs.add(event.data.job_id)
          }
          messages = next
          pendingEvents.splice(index, 1)
          index = 0
        }
        return messages
      })
      // 先处理完早到的更高修订，再读取 Zustand 的最终消息，避免旧快照提前写入 true。
      if (audits.length) syncChatAssetAuditCanvas(audits, mediaContext)
    }
    // 按原消息轮次检查取消和登记 Job；续接中首次落位的清单与媒体共用本轮视口批次。
    const syncParts = (parts: MusePart[], ownerRunId = runId) => {
      if (findBlockingChatCancellation(sessionKey, ownerRunId)) return
      const fresh = parts.filter((part): part is MuseGenerationChecklist => part.type === 'card.generation_checklist' && pendingChecklists.has(checklistStreamKey(part)))
      const restored = parts.filter(part => part.type !== 'card.generation_checklist' || !fresh.includes(part))
      try {
        if (restored.length) deps.onParts?.(restored, { ...mediaContext, origin: 'restore' })
        if (fresh.length) {
          deps.onParts?.(fresh, { ...mediaContext, origin: 'create' })
          for (const part of fresh) pendingChecklists.delete(checklistStreamKey(part))
        }
      }
      catch (error) { deps.onRuntimeError?.(tabId, 'recoveryError', error instanceof Error ? error.message : '清单落位失败') }
      // 新旧回执仍整批交给原查询入口，仅标记续接时需要聚焦的新增任务。
      deps.onJob?.(readMusePartJobs(parts), { ...mediaContext, runId: ownerRunId,
        ...(newMediaJobs.size ? { focusJobIds: newMediaJobs } : {}) })
    }
    // 新清单记录实时来源；审核随缓冲归并完成同步，不触发重复落图或 Job 查询。
    const handlePart = (event: PartEvent) => {
      if (event.event === 'card.generation_checklist') {
        const key = checklistStreamKey(event.data)
        if (!knownChecklists.has(key)) pendingChecklists.add(key)
        knownChecklists.add(key)
      }
      pendingEvents.push(event)
      flushParts()
      if (event.event === 'media.asset_audit') return
      setMessages(messages => {
        const owner = messages.find(message => message.id === event.data.message_id)
        if (owner?.parts) syncParts(owner.parts, owner.runId)
        return messages
      })
    }
    // 中断响应不确定时保留锁和原运行，并读取后端事实。
    const recoverCommand = () => {
      if (settled || !ownsRun() || abortRequested) return
      release()
      void deps.reloadHistory?.(tabId, 'command-uncertain')
      resolve()
    }

    // 已释放连接拒绝迟到帧；重复 initial 不再执行首次受理和落图。
    const onEvent = (event: MuseCanvasStreamEvent) => {
      if (settled || !ownsRun()) return
      if ((abortRequested || findBlockingChatCancellation(sessionKey, runId, input.requestId)) && event.event !== 'initial') return
      connected()
      switch (event.event) {
        case 'initial': {
          const nextRunId = trim(event.data.run_id)
          const requestId = event.data.request_id
          const resuming = Boolean(input.resuming && runId && !isMuseCanvasTempMessageId(runId))
          const pointer = resuming ? readActiveChatRunPointer(sessionKey) : null
          const expected = input.requestId ?? (pointer?.runId === runId ? pointer?.requestId : undefined)
          // 已知原轮的订阅可缺省请求身份，显式冲突仍拒绝。缺省值不能认领尚未受理的临时消息。
          const omitted = requestId == null || requestId === ''
          if (!nextRunId || (runId && runId !== nextRunId) || (!resuming && omitted)
            || (expected && requestId !== expected && !(resuming && omitted))
            || (!omitted && !trim(requestId))) throw new Error('initial 与原请求或运行身份不一致')
          // 查询到活动运行并不证明本次发送已受理。只有回放的 request_id 匹配才能归并临时气泡。
          const pending = readPendingChatSubmission(sessionKey)
          const matched = pending && !pending.acceptedRunId && pending.payload.requestId === event.data.request_id ? pending : null
          if (runId && !matched) { resolveReady(); return }
          const tempUserId = matched?.payload.requestId ?? userId
          runId = nextRunId || runId
          userId = runId
          live().recordEvent(sessionKey, event)
          setMessages((prev) => rekeyMuseCanvasBubble(prev, tempUserId, runId, input.userMessage))
          if (findBlockingChatCancellation(sessionKey, runId, input.requestId)) {
            if (input.requestId) acceptChatSubmission({ sessionKey, runId, requestId: input.requestId,
              userMessageId: userId, assistantMessageId: currentId, canvasProjectId: input.canvasProjectId,
              canvasFlowId: input.canvasFlowId, updatedAt: Date.now() })
          } else {
            const accepted = persistPointer(true, matched?.payload.requestId ?? input.requestId)
            setMessages(messages => messages.map(message => message.id === runId && message.role === 'user'
              ? { ...message, runId, submission: accepted ? undefined : input.requestId
                ? { requestId: input.requestId, status: 'sync-failed' } : message.submission } : message))
            if (accepted) deps.onAccepted?.(tabId)
          }
          resolveReady()
          applyCancellation()
          return
        }
        case 'message.created': case 'message.resumed': {
          const { message_id: messageId, index } = event.data
          const replacePlaceholder = firstSegment && !input.resuming && index === 1
          firstSegment = false
          const placeholder = currentId
          currentId = messageId
          recovery.segment = { messageId, index }
          persistPointer()
          setMessages(previous => openBubble(replacePlaceholder ? rekeyMuseCanvasBubble(previous, placeholder, messageId) : previous, messageId, userId, index))
          flushParts()
          // 来源消息晚到时，缓冲片段归并后也必须通知落图和 Job 入口。
          setMessages(messages => {
            const owner = messages.find(message => message.id === messageId)
            if (owner?.parts?.length) syncParts(owner.parts, owner.runId)
            return messages
          })
          return
        }
        case 'message.snapshot': {
          const { message_id: messageId, index, status, parts } = event.data
          for (const part of parts) if (part.type === 'card.generation_checklist') knownChecklists.add(checklistStreamKey(part))
          // 跨轮卡片在已知消息中保留原 runId；新快照属于所接回的轮次。
          setMessages(previous => {
            const existing = previous.find(message => message.id === messageId)
            const base = existing ?? newAssistantBubble(messageId, runId, index)
            const message = mergeMuseSnapshot({ ...base, index, messageStatus: status,
              phase: status === 'in_progress' ? 'thinking' : 'final', waiting: status === 'paused' }, parts)
            if (status === 'completed' && message.runId === runId) markCompleted({ messageId, index })
            syncParts(message.parts ?? [], message.runId)
            return protectChecklistVersions(placeBubble(previous, message, message.runId!, index))
          })
          for (let i = pendingEvents.length - 1; i >= 0; i--) {
            if (pendingEvents[i].data.message_id === messageId && pendingEvents[i].event !== 'media.asset_audit') pendingEvents.splice(i, 1)
          }
          flushParts(parts)
          return
        }
        case 'message.paused': case 'message.completed': case 'message.cancelled': case 'message.failed': {
          const status = event.event === 'message.paused' ? 'paused' : event.event === 'message.completed' ? 'completed'
            : event.event === 'message.cancelled' ? 'cancelled' : 'failed'
          setMessages(previous => patchMessage(previous, event.data.message_id, message => {
            if (status === 'completed' && message.runId === runId && message.index !== undefined) markCompleted({ messageId: message.id, index: message.index })
            if (message.messageStatus && ['completed', 'cancelled', 'failed'].includes(message.messageStatus) && status === 'paused') return message
            return { ...message, messageStatus: status, phase: 'final', waiting: status === 'paused' }
          }))
          return
        }
        case 'error':
          errorText = formatAgentsStreamErrorMessage(event.data)
          deps.onRuntimeError?.(tabId, 'connectionError', errorText)
          return
        case 'done': {
          // done 本身就是释放输入的依据，不再查询上一条消息是否需要确认。
          settle(event.data.reason, event.data.notice)
          if (pendingEvents.length) void deps.reloadHistory?.(tabId, 'state-changed')
          return
        }
        default: handlePart(event)
      }
    }

    // 开流前注册控制柄，确保等待响应头时也能取消或卸载。
    control = {
      runId: () => runId,
      ready,
      // 返回值只表示本地停收。释放编辑锁后由取消核对状态单独拦截下一次提交。
      cancelPendingRequest: requestId => {
        if (!input.requestId || requestId !== input.requestId || runId || !ownsRun() || (settled && !abortRequested)) return false
        abortRequested = true
        release()
        setMessages(messages => updateChatSubmissionMessage(messages, requestId, 'cancel-unknown'))
        live().endRun(sessionKey, 'ended')
        deps.setRunning(tabId, false)
        resolve()
        return true
      },
      detach: () => {
        if (settled) return
        release()
        if (ownsRun()) {
          setChatConnection(tabId)
          deps.setRunning(tabId, false)
        }
        resolve()
      },
      forceAbort: recoverCommand,
      // 停止复用同一取消事务，立即断流；后台取消失败由接口核对后恢复。
      abortWhenReady: () => {
        if (settled || abortRequested) return
        void cancelChatSession({ sessionKey, control }).catch(() => {})
      },
    }
    deps.registerControl(tabId, control)
    unsubscribeCancellation = subscribeChatCancellations(applyCancellation)
    applyCancellation()
    if (settled || controller.signal.aborted) return
    // 退避期间保留同一控制柄；离开或被新一轮取代后不得再发请求。
    const open = async () => {
      if (settled || controller.signal.aborted) return
      if (!ownsRun()) { release(); resolve(); return }
      // 流读超时从响应头之后才开始计算，另限续接建连时间，防止一直停在重连中。
      const deadline = input.resuming ? setTimeout(() => onDisconnect(new Error('续接超时')), 30000) : undefined
      controller.signal.addEventListener('abort', () => clearTimeout(deadline), { once: true })
      try {
        const stopStream = await input.open({ onEvent, onOpen: connected, onError: onDisconnect }, controller.signal)
        if (settled || controller.signal.aborted) stopStream()
        else stop = stopStream
      } catch (error) {
        if (settled || !ownsRun() || abortRequested) return
        if (input.resuming) {
          onDisconnect(error instanceof Error ? error : new Error('接回失败'))
          return
        }
        release()
        deps.setRunning(tabId, false)
        reject(error)
      } finally { clearTimeout(deadline) }
    }
    // 浏览器可能在流读取报错前先通知离线，立即释放旧流，迟到回调由 settled 拦截。
    const offline = () => onDisconnect(new Error('网络已断开'), true)
    // 正常答卡或首次加载后订阅沿用原等待行，只有网络恢复才显示重连提示。
    if (input.resuming && (input.reconnects || !navigator.onLine)) {
      scheduleChatStream(tabId, controller.signal, chatReconnectDelays[(input.reconnects ?? 1) - 1], open, offline)
    } else {
      window.addEventListener('offline', offline, { signal: controller.signal })
      void open()
    }
  })
}

// 历史确认后按原运行订阅，手动或联网恢复的首次请求计入重试预算；待回答时不建立连接。
export async function attachMuseCanvasActiveRun(
  deps: MuseCanvasRunDeps,
  input: { tabId: string; sessionKey: string; activeRun: MuseCanvasActiveRun; history?: ChatMessage[]; canvasProjectId?: string; canvasFlowId?: string; isCurrent?: () => boolean },
): Promise<boolean> {
  const { tabId, sessionKey, activeRun, history = [] } = input
  const runId = trim(activeRun.runId)
  if (!runId || (input.isCurrent && !input.isCurrent())) return false
  const cancellation = findBlockingChatCancellation(sessionKey, runId)
  if (cancellation) {
    deps.setRunning(tabId, cancellation.status !== 'cancelled')
    return false
  }
  const userIndex = history.findIndex((message) => message.id === runId && message.role === 'user')
  const current = userIndex < 0 ? undefined : history.filter(message => message.role === 'assistant' && message.runId === runId).at(-1)
  const store = useLiveChatRunStore.getState()
  const existing = readLiveChatRunBySessionKey(sessionKey)
  // 历史确认轮次仍活跃时，清掉本地连接终态，重新建立运行锁。
  if (existing?.runId === runId && existing.status !== 'running') store.clearRun(sessionKey)
  store.startRun({
    runId, userMessageId: runId, sessionKey,
  })
  // 刷新恢复到待回答轮次时保留卡片身份，主输入同样开放，不建立空等的订阅。
  if (activeRun.pendingAsk) {
    setChatConnection(tabId)
    store.endRun(sessionKey, 'ended')
    deps.setRunning(tabId, false)
    return true
  }
  void runMuseCanvasTurn(deps, {
    isCurrent: input.isCurrent, tabId, sessionKey, runId, userMessageId: runId, assistantMessageId: current?.id || '', resuming: true,
    reconnects: chatConnectionPhase(tabId) || !navigator.onLine ? 1 : undefined,
    canvasProjectId: input.canvasProjectId, canvasFlowId: input.canvasFlowId,
    open: (handlers, signal) => agentsChatRunEventsStream({ sessionId: sessionKey, runId, managedRetry: true }, handlers, signal),
  }).catch((error: unknown) => console.warn('[ai-chat] muse_canvas reattach failed', error))
  return true
}
