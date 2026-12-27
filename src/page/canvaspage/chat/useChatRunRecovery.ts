// 恢复后端绑定的唯一会话；窗口间只同步运行事务，不同步未发送输入。
import React from 'react'
import { getMemoryContext } from '@/api/memory'
import { useLiveChatRunStore } from '@/stores/liveChatRunStore'
import type { ChatMessage } from '@/stores/chatRuntimeStore'
import type { ChatRuntimeErrorSource } from './chatErrorPresentation'
import type { CanvasChatSession } from '@/api/projectChat'
import { mapMemoryConversationItemToChatMessage } from './chatMessageRuntime'
import { attachMuseCanvasActiveRun, type ChatRecoveryReason, type MuseCanvasRunControl, type MuseCanvasRunDeps } from './museCanvasRun'
import { clearChatCancellation } from './chatCancellation'
import { clearActiveChatRunPointer, readChatRecoveryState, writeActiveChatRunPointer } from './chatRunRecovery'
import { isChatIdentity } from './chatRecoveryData'
import { reconcileChatJobs } from './chatJobs'
import { syncChatAssetAuditCanvas } from './chatAssetAuditCanvas'
import { chatStorageKey } from './chatStorage'
import { chatConnectionPhase, setChatConnection } from './chatConnection'
import { subscribeChatWindowChanges, withChatRecoveryWrite, withChatWindowLock } from './chatWindowSync'
import { useHomeChatEntryStore } from '@/stores/homeChatEntryStore'
import { pollHomeChatContext, materializeHomeChatEntry, finishHomeChatEntry } from './homeChatEntryRecovery'
import { clearChatCancellationStates, findChatCancellation, readChatCancellations, subscribeChatCancellations, writeChatCancellationState } from './chatCancellationState'

type Input = {
  museRunDeps: MuseCanvasRunDeps
  museRunControlRef: React.RefObject<Map<string, MuseCanvasRunControl>>
  session: CanvasChatSession | null
  currentFlowId: string
  currentProjectId: string
}

// 合并核对时保留手动查询意图，自动联网不替用户关闭待确认提示。
const recoveryPriority: ChatRecoveryReason[] = ['initial-load', 'state-changed', 'stream-ended', 'command-uncertain', 'reconnect-failed', 'online', 'retry']

// 协调当前画布的初始化、联网和手动恢复。停止后只核对会话，不重发请求或猜测运行归属。
export function useChatRunRecovery(input: Input) {
  const latest = React.useRef(input)
  latest.current = input
  const epoch = React.useRef(0)
  const mounted = React.useRef(false)
  const initialRequested = React.useRef(false)
  const inflight = React.useRef(new Set<string>())
  const queued = React.useRef(new Map<string, ChatRecoveryReason>())
  const contextRequests = React.useRef(new Set<AbortController>())
  const scope = chatStorageKey('scope', input.currentProjectId, input.currentFlowId)
  const bindingId = input.session?.sessionId ?? ''
  // 加载态按作用域隔离，切换会话的首帧不沿用上一会话的完成状态。
  const [historyLoad, setHistoryLoad] = React.useState({ scope, bindingId, loading: Boolean(bindingId) })
  const loading = Boolean(bindingId) && (historyLoad.scope !== scope || historyLoad.bindingId !== bindingId || historyLoad.loading)
  const scopeRef = React.useRef(scope)
  scopeRef.current = scope
  // 自动与手动重试共享在途查询；手动核对成功后只撤下对应请求的本地提示。
  const recover = React.useCallback(async (tabId: string, reason: ChatRecoveryReason = 'initial-load'): Promise<void> => {
    if (!mounted.current) return
    const { session, museRunDeps: deps, museRunControlRef: controls, currentProjectId, currentFlowId } = latest.current
    if (!session || session.sessionId !== tabId || session.projectId !== currentProjectId || session.flowId !== currentFlowId) return
    if (reason === 'initial-load' && initialRequested.current) return
    const retrying = reason === 'retry' || reason === 'online'
    if (retrying && controls.current.has(tabId)) return
    const recoveryAtStart = readChatRecoveryState(session.sessionId)
    const observedRun = useLiveChatRunStore.getState().runsBySessionKey[session.sessionId]
    const targetRunId = controls.current.get(tabId)?.runId() || (recoveryAtStart.pendingSubmission
      ? recoveryAtStart.pendingSubmission.acceptedRunId : recoveryAtStart.activeRun?.runId || observedRun?.runId)
    const targetRequestId = recoveryAtStart.pendingSubmission?.payload.requestId
    const cancellationAtStart = findChatCancellation(session.sessionId, targetRunId, targetRequestId)
    if (cancellationAtStart?.status === 'cancelling') return
    const settledCancellations = readChatCancellations(session.sessionId).filter(record => record.status !== 'cancelling')
    // 所有排队入口统一合并优先级，普通状态通知不能覆盖命令或失败恢复意图。
    const queueRecovery = (next: ChatRecoveryReason) => {
      const previous = queued.current.get(tabId)
      if (!previous || recoveryPriority.indexOf(next) > recoveryPriority.indexOf(previous)) queued.current.set(tabId, next)
    }
    if (inflight.current.has(tabId)) {
      // 只有离线已中止旧查询、联网早于其 finally 的窗口需要排队；其余重复点击直接合并。
      if (retrying && chatConnectionPhase(tabId) !== 'offline') return
      queueRecovery(reason)
      return
    }
    const version = epoch.current
    const identity = scopeRef.current
    // 同时核对 React 生命周期与当前用户，身份更新但尚未重渲染时也不能回写旧请求。
    const isCurrent = () => epoch.current === version && latest.current.session?.sessionId === session.sessionId && scopeRef.current === identity
      && identity === chatStorageKey('scope', currentProjectId, currentFlowId)
    inflight.current.add(tabId)
    setHistoryLoad({ scope: identity, bindingId: session.sessionId, loading: true })
    // 任何首页查询都承担初始化；空列表也正常完成，失败后只接受明确重试或必要恢复。
    initialRequested.current = true
    if (reason === 'initial-load' || controls.current.has(tabId)) deps.setRunning(tabId, true)

    // 命令受理结果不明时重取最近历史与活动运行，先拆本地流以免旧问答状态一直盖住历史。
    if (reason === 'command-uncertain' && !readChatRecoveryState(session.sessionId).pendingSubmission) controls.current.get(tabId)?.detach()
    const recovering = reason === 'reconnect-failed' || retrying || reason === 'command-uncertain'
    let errorSource: ChatRuntimeErrorSource = 'historyLoadError'
    let beforeQuery = ''
    const queryController = new AbortController()
    contextRequests.current.add(queryController)
    // 网络黑洞也须结束等待；首页交接沿用自身的轮询超时。
    let deadline: ReturnType<typeof setTimeout> | undefined
    let timedOut = false
    // 查询的异步落图／写入仅在本次请求仍存活时执行；不能把此信号用于后续长连接。
    const canApplyQuery = () => isCurrent() && !queryController.signal.aborted
    const unsubscribeCancellation = subscribeChatCancellations(() => {
      // 新点击或重试取消必须废弃旧查询，避免其响应清除新的请求状态。
      if (readChatCancellations(session.sessionId).some(record => record.status === 'cancelling')) {
        queued.current.delete(tabId)
        queryController.abort()
      }
    })
    try {
      if (!navigator.onLine) {
        if (!controls.current.has(tabId)) setChatConnection(tabId, 'offline')
        return
      }
      if ((recovering || cancellationAtStart?.status === 'cancel-unknown') && !controls.current.has(tabId)) {
        setChatConnection(tabId, 'syncing')
        // 首帧前停止有单独的提交限制，查询期间保留编辑能力。
        if (cancellationAtStart?.status !== 'cancel-unknown') deps.setRunning(tabId, true)
      }
      beforeQuery = readChatRecoveryState(session.sessionId).fingerprint
      const entry = useHomeChatEntryStore.getState().entry
      const homeEntry = entry?.sessionId === session.sessionId && entry.projectId === currentProjectId && entry.flowId === currentFlowId ? entry : null
      if (!homeEntry) deadline = setTimeout(() => { timedOut = true; queryController.abort() }, 30000)
      const response = homeEntry ? await pollHomeChatContext(homeEntry, queryController.signal, canApplyQuery)
        : await getMemoryContext({ sessionId: session.sessionId }, queryController.signal)
      clearTimeout(deadline)
      if (!isCurrent() || queryController.signal.aborted) return
      // 查询期间本轮已收到 done，丢弃查询到的旧运行态，不重新订阅或锁住会话。
      const currentRun = useLiveChatRunStore.getState().runsBySessionKey[session.sessionId]
      if (observedRun?.status === 'running' && currentRun?.status === 'ended'
        && observedRun.runId === currentRun.runId && observedRun.userMessageId === currentRun.userMessageId) return
      // 查询期间另一个窗口已提交或完成：丢弃旧响应，重新核对，不能用旧空闲状态解锁新运行。
      if (beforeQuery !== readChatRecoveryState(session.sessionId).fingerprint) {
        // 保留既有排队意图；本次查询重做时也不能丢掉手动／命令／失败恢复语义。
        queueRecovery(reason === 'initial-load' ? 'state-changed' : reason)
        return
      }
      // 缺失状态不等于空闲；在落图、清理记录或更新消息之前停止，保留原运行与取消意图。
      if (response.activeRun !== null && (!isChatIdentity(response.activeRun?.runId) || response.activeRun.runId.startsWith('m_ai_'))) {
        if (!controls.current.has(tabId)) setChatConnection(tabId, 'failed')
        deps.onRuntimeError?.(tabId, 'recoveryError', '运行状态未确认，请重新查询对话记录')
        return
      }
      // 消息转换也可能失败，必须先完成它，才能清理运行指针或取消意图。
      const history = response.items.map(mapMemoryConversationItemToChatMessage)
        .filter((message): message is ChatMessage => Boolean(message))
      if (homeEntry) {
        // 落图和保存会更新本地事务指纹；失败保留标识，等待显式重试，不能自动反复保存。
        try { await materializeHomeChatEntry(homeEntry, response, canApplyQuery) }
        finally { beforeQuery = readChatRecoveryState(session.sessionId).fingerprint }
        if (!canApplyQuery()) return
      }
      // 与提交共享锁；观察窗口不能在 initial 转换期间把旧 pending 写回去。
      let appliedFingerprint = beforeQuery
      let applied = false
      errorSource = 'recoveryError'
      await withChatRecoveryWrite(session.sessionId, () => {
        if (!canApplyQuery() || beforeQuery !== readChatRecoveryState(session.sessionId).fingerprint) return
        if (response.activeRun !== null) {
          const saved = writeActiveChatRunPointer({ sessionKey: session.sessionId, runId: response.activeRun.runId,
            canvasProjectId: currentProjectId, canvasFlowId: currentFlowId, updatedAt: Date.now() })
          if (!saved) deps.onRuntimeError?.(tabId, 'recoveryError', '恢复记录尚未保存到浏览器，刷新可能丢失，请重试保存')
        } else {
          clearActiveChatRunPointer(session.sessionId)
        }
        // activeRun 决定当前运行，空闲不等于取消成功；取消反馈不能形成另一套持久状态。
        for (const record of settledCancellations) clearChatCancellation(session.sessionId, record.runId, record.requestId)
        appliedFingerprint = readChatRecoveryState(session.sessionId).fingerprint
        applied = true
      })
      if (!canApplyQuery()) return
      // 查询与新 Chat 竞争时不应用旧响应；等待本次操作释放锁后重新读取。
      if (!applied) {
        await withChatWindowLock(chatStorageKey('submit-lock', session.sessionId), () => {}, true)
        if (canApplyQuery()) queueRecovery(recovering ? reason : 'state-changed')
        return
      }
      if (appliedFingerprint !== readChatRecoveryState(session.sessionId).fingerprint) {
        queueRecovery(reason === 'initial-load' ? 'state-changed' : reason)
        return
      }
      const control = controls.current.get(tabId)
      if (control && (response.activeRun === null || (control.runId() && control.runId() !== response.activeRun.runId))) control.detach()
      // 只有接口确认原运行继续执行才保留失败提示；该提示不再阻止后续请求或卡片操作。
      const continued = settledCancellations.filter(record => record.status === 'failed' && record.runId
        && response.activeRun?.runId === record.runId && !response.activeRun.pendingAsk)
      clearChatCancellationStates(session.sessionId, settledCancellations.filter(record => !continued.includes(record)).map(record => record.operationId))
      for (const record of continued) {
        if (record.resumedRunId !== record.runId) writeChatCancellationState(session.sessionId, { ...record, resumedRunId: response.activeRun!.runId })
      }
      // 历史只能确认当前会话状态。首帧前的本地提交保留异常标记，等待明确身份匹配。
      deps.setMessages(previous => previous.map(message => message.submission && settledCancellations.some(record => record.status !== 'cancel-unknown' && record.requestId === message.submission?.requestId)
        ? { ...message, submission: undefined } : message), tabId)
      // 历史暂未收录任何本轮内容时保留本地半段回复，待订阅快照补齐。
      const activeId = response.activeRun?.runId
      const localRunId = activeId && activeId === observedRun?.runId && !history.some(message => message.runId === activeId)
        ? activeId : undefined
      deps.onHistoryPage?.(tabId, response, history, controls.current.get(tabId)?.runId() || localRunId)
      // 断线期间可能已结束，使用接回前已记录的运行身份；普通历史浏览不触发回写。
      const auditRunId = response.activeRun?.runId ?? homeEntry?.runId ?? recoveryAtStart.activeRun?.runId
      const canvasScope = { canvasProjectId: currentProjectId, canvasFlowId: currentFlowId, sessionKey: session.sessionId }
      if (auditRunId && !settledCancellations.some(record => record.runId === auditRunId && record.status === 'cancelled')) {
        const audits = history.filter(message => message.runId === auditRunId)
          .flatMap(message => message.parts ?? []).filter(part => part.type === 'media.asset_audit')
        syncChatAssetAuditCanvas(audits, canvasScope)
      }
      // 历史已提交即可结束占位加载，不等待后续活动运行的事件订阅。
      setHistoryLoad({ scope: identity, bindingId: session.sessionId, loading: false })
      if (homeEntry) finishHomeChatEntry(homeEntry)
      reconcileChatJobs(history, canvasScope)
      if (response.activeRun !== null) {
        // 只按接口中的真实运行续接；不补发 abort，也不将未知 requestId 绑定到该运行。
        if (!canApplyQuery() || controls.current.has(tabId)) return
        if (reason === 'reconnect-failed' && !response.activeRun.pendingAsk) {
          // 耗尽本轮预算后停在原会话，等待用户重试或下一次联网，不循环查询。
          setChatConnection(tabId, 'failed')
          useLiveChatRunStore.getState().endRun(session.sessionId, 'ended')
          deps.setRunning(tabId, true)
          return
        }
        errorSource = 'connectionError'
        await attachMuseCanvasActiveRun(deps, { tabId, sessionKey: session.sessionId, activeRun: response.activeRun,
          canvasProjectId: currentProjectId, canvasFlowId: currentFlowId, history, isCurrent })
      } else {
        controls.current.get(tabId)?.detach()
        useLiveChatRunStore.getState().endRun(session.sessionId, 'ended')
        deps.setRunning(tabId, false)
        const recovery = readChatRecoveryState(session.sessionId)
        // 空闲不证明请求未受理；只有原提交仍在等待确认时才保留只读查询入口。
        const pending = recovery.pendingSubmission
        const showUncertain = recovering && reason !== 'retry' && cancellationAtStart?.status !== 'cancel-unknown'
          && pending?.phase === 'posting' && !pending.conflictRunId && !pending.acceptedRunId
        setChatConnection(tabId, showUncertain ? 'uncertain' : undefined)
        if (recovery.error) deps.onRuntimeError?.(tabId, 'recoveryError', recovery.error)
      }
    } catch (error) {
      if (isCurrent() && (timedOut || !queryController.signal.aborted)) {
        if (!controls.current.has(tabId)) setChatConnection(tabId, navigator.onLine ? 'failed' : 'offline')
        // 独立连接提示承接网络错误；业务错误保留服务端原文。
        if (!timedOut && navigator.onLine && (error as { code?: string })?.code !== 'ERR_NETWORK') {
          deps.onRuntimeError?.(tabId, errorSource, error instanceof Error ? error.message : '恢复会话失败，请重试')
        }
        if (beforeQuery !== readChatRecoveryState(session.sessionId).fingerprint) {
          queueRecovery(reason === 'initial-load' ? 'state-changed' : reason)
        } else if (!controls.current.has(tabId)) {
          // 保留已有运行锁；done 后的后台查询失败不能重新锁定已开放的输入。
          useLiveChatRunStore.getState().endRun(session.sessionId, 'ended')
        }
      }
    } finally {
      clearTimeout(deadline)
      contextRequests.current.delete(queryController)
      unsubscribeCancellation()
      queryController.abort()
      if (isCurrent()) {
        setHistoryLoad({ scope: identity, bindingId: session.sessionId, loading: false })
        inflight.current.delete(tabId)
        const next = queued.current.get(tabId)
        queued.current.delete(tabId)
        // 新通知可能属于另一轮；交给入口重新判定身份，不能用旧取消目标吞掉新轮恢复。
        if (next) void recover(tabId, next)
      }
    }
  }, [])
  React.useEffect(() => {
    mounted.current = true
    epoch.current += 1
    initialRequested.current = false
    inflight.current.clear(); queued.current.clear()
    return () => {
      mounted.current = false
      epoch.current += 1
      contextRequests.current.forEach(controller => controller.abort())
      contextRequests.current.clear()
      latest.current.museRunControlRef.current.forEach(control => control.detach())
      inflight.current.clear(); queued.current.clear()
    }
  }, [scope, bindingId])
  React.useEffect(() => {
    if (!bindingId) return
    const version = epoch.current
    // StrictMode 首轮清理先使版本失效，避免发出最终不会使用的初始化请求。
    queueMicrotask(() => {
      if (epoch.current === version) void recover(bindingId, 'initial-load')
    })
  }, [scope, bindingId, recover])
  // 两种入口都只恢复当前会话，保留触发来源以区分联网同步和用户主动核对。
  const retryConnection = React.useCallback((reason: 'online' | 'retry') => {
    if (!bindingId || latest.current.session?.sessionId !== bindingId || scopeRef.current !== scope) return
    const phase = chatConnectionPhase(bindingId)
    if (navigator.onLine && (phase === 'offline' || phase === 'failed' || phase === 'uncertain')) void recover(bindingId, reason)
  }, [scope, bindingId, recover])
  React.useEffect(() => {
    if (!bindingId) return
    // 离线时放弃在途历史查询，联网后重新核对；闲置会话无需主动请求。
    const offline = () => {
      if (latest.current.museRunControlRef.current.has(bindingId)) return
      if (!inflight.current.has(bindingId) && !chatConnectionPhase(bindingId)) return
      setChatConnection(bindingId, 'offline')
      contextRequests.current.forEach(controller => controller.abort())
    }
    // 联网事件不等同于点击“重新查询”。
    const online = () => retryConnection('online')
    window.addEventListener('offline', offline)
    window.addEventListener('online', online)
    return () => {
      window.removeEventListener('offline', offline)
      window.removeEventListener('online', online)
    }
  }, [bindingId, retryConnection])
  React.useEffect(() => {
    if (!bindingId) return
    // 每条未确认的停止或失败回执只发起一次自动核对，查询失败留给用户重试。
    const pendingChecks = () => readChatCancellations(bindingId).filter(record =>
      record.status === 'cancel-unknown' || (record.status === 'failed' && !record.resumedRunId))
    let known = new Set(pendingChecks())
    return subscribeChatCancellations(() => {
      if (readChatCancellations(bindingId).some(record => record.status === 'cancelling')) setChatConnection(bindingId)
      const failed = pendingChecks()
      const changed = failed.some(record => !known.has(record))
      known = new Set(failed)
      // 失败只触发一次只读核对；查询异常不循环重试，也不重发生成或取消接口。
      if (changed) void recover(bindingId, 'state-changed')
    })
  }, [scope, bindingId, recover])
  React.useEffect(() => {
    const session = input.session
    if (!session) return
    // 只比较运行与提交身份，分段消息 ID 和更新时间不需要重新建立订阅。
    const identity = (sessionKey: string) => {
      const state = readChatRecoveryState(sessionKey)
      return JSON.stringify([state.activeRun?.runId, state.pendingSubmission?.payload.requestId, state.error])
    }
    let known = identity(session.sessionId)
    return subscribeChatWindowChanges(key => {
      const command = key === chatStorageKey('command', session.sessionId)
      if (key && !command && key !== chatStorageKey('recovery', session.sessionId)) return
      const next = identity(session.sessionId)
      if (!key || command || known !== next) {
        known = next
        // 通知不含运行身份，不能以迟到通知直接拆掉新连接。
        void recover(session.sessionId, 'state-changed')
      }
    }, { refreshOnFocus: false })
  }, [scope, bindingId, recover])
  return { recover, loading, retryConnection: () => retryConnection('retry') }
}
