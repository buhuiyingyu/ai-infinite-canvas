// 协调发送即时入列与输入清空，使用提交快照完成可取消准备及唯一 Muse 执行链路。
import { readChecklistSource } from './chatChecklistState'
import { captureChatInsertion } from './canvasInsertion'
import { captureCanvasInteraction } from '../canvasNodeFocus'
import { agentsChatStream } from '@/api/chat'
import { chatStorageKey } from './chatStorage'
import { setChatConnection } from './chatConnection'
import { prepareChatResources, planChatReferenceNodes, resolveChatNodeMentions, saveExistingChatReferences } from './chatReferencePreparation'
import { type ApiRequestError } from '@/api/client'
import type { MuseGenerationOptions, MuseMode } from '@/api/types'
import { toast } from '@/components/toast'
import { showChatError, clearChatError } from './chatErrorPresentation'
import { createUuid } from '@/lib/uuid'
import type { ChatMessage, ChatSelectableSkill, ChatSelectedEntity, ChatSessionRuntimeState } from '@/stores/chatRuntimeStore'
import { isChatInputLocked, useAiChatRuntimeStore } from '@/stores/chatRuntimeStore'
import { useLiveChatRunStore } from '@/stores/liveChatRunStore'
import { useRFStore } from '@/stores/canvasStore'
import { useUIStore } from '@/stores/uiStore'
import { readChatAuditDisplay } from './chatAuditMaterials'
import { fromReactFlowGraph, type GraphNode } from '../graphDocument'
import React from 'react'
import type { ChatReferenceMedia } from './ChatAttachments'
import type { AttachedDoc } from './attachedDocs'
import { clearChatCancellation } from './chatCancellation'
import { findChatCancellation } from './chatCancellationState'
import { buildUserAttachedAssets, formatNowTime } from './chatMessageRuntime'
import type { AiChatPreferenceMode } from './chatPanelLayout'
import { readChatRecoveryState, updateChatSubmission, writePendingChatSubmission, clearPendingChatSubmission } from './chatRunRecovery'
import { buildChatSendRequestPayload } from './chatSendRequest'
import { resolveEffectiveChatSessionKey } from './chatSessionKey'
import type { CanvasChatSession } from '@/api/projectChat'
import { runMuseCanvasTurn, type MuseCanvasRunDeps } from './museCanvasRun'
import { buildSkillRefs } from '@/page/components/skills/inlineSkill'
import { buildMuseRefs, type ChatMention } from './museRefs'
import { saveTextNodeChanges } from '../nodes/function/text-edit'
import { notifyChatCommand, withChatWindowLock } from './chatWindowSync'
import { updateChatSubmissionMessage, waitForChatPreparation, type ChatSubmissionState } from './chatSubmissionState'

export type ChatPreparation = { cancel: () => Promise<void> }
type Input = {
  museRunDeps: MuseCanvasRunDeps
  museMode: MuseMode
  museMentions: ChatMention[]
  getGenerationOptions: () => MuseGenerationOptions
  preparationsRef: React.RefObject<Map<string, ChatPreparation>>
  session: CanvasChatSession | null
  selectedSkills: ChatSelectableSkill[]
  currentSessionId: string
  attachedDocs: AttachedDoc[]
  currentFlowId: string
  currentProjectId: string
  draft: string
  isSessionSending: boolean
  mode: AiChatPreferenceMode
  referenceMedia: ChatReferenceMedia[]
  selectedEntities?: ChatSelectedEntity[]
  attachmentsBlocked?: boolean
  materialLimitReason?: string
  setMode: React.Dispatch<React.SetStateAction<AiChatPreferenceMode>>
  updateSessionRuntime: (tabId: string, updater: (current: ChatSessionRuntimeState) => ChatSessionRuntimeState) => void
  onUserMessageQueued?: () => void
}

// 比较点击时的输入内容；获取提交锁期间新增的正文、文档或引用不能被旧点击清空。
function inputFingerprint(value: Pick<ChatSessionRuntimeState, 'draft' | 'attachedDocs' | 'museMentions' | 'selectedSkills' | 'manualReferences' | 'selectedEntities' | 'composerMode' | 'composerSelections'>): string {
  return JSON.stringify([value.draft, value.attachedDocs, value.museMentions, value.selectedSkills, value.manualReferences, value.selectedEntities, value.composerMode, value.composerSelections])
}

// 发送前核对取消状态并固定快照。入列后只清空该次输入，恢复和取消均保留后续草稿。
export function useChatSend(input: Input) {
  const viewOnly = useUIStore(state => state.viewOnly)
  const sessionKey = resolveEffectiveChatSessionKey({ session: input.session, projectId: input.currentProjectId, flowId: input.currentFlowId })
  const recoveryState = readChatRecoveryState(sessionKey)
  const pendingSubmission = recoveryState.pendingSubmission
  const scope = chatStorageKey('scope', input.currentProjectId, input.currentFlowId)
  const currentScope = React.useRef(scope)
  currentScope.current = scope
  const currentSessionKey = React.useRef(sessionKey)
  currentSessionKey.current = sessionKey
  const mounted = React.useRef(true)
  const currentOperation = React.useRef<string | null>(null)
  React.useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  const hasInput = Boolean(input.draft.trim() || input.referenceMedia.length || input.selectedEntities?.length || input.attachedDocs.length || input.selectedSkills.length)
  // 核对首帧前停止时允许编辑草稿，但按钮和键盘提交都要等待会话查询成功。
  const hasUnfinishedCancellation = () => {
    const state = readChatRecoveryState(sessionKey)
    const cancellation = findChatCancellation(sessionKey, state.pendingSubmission
      ? state.pendingSubmission.acceptedRunId : state.activeRun?.runId, state.pendingSubmission?.payload.requestId)
    return cancellation?.status === 'cancelling' || cancellation?.status === 'cancel-unknown'
  }
  const canSendMessage = Boolean(!viewOnly && sessionKey && !hasUnfinishedCancellation() && !isChatInputLocked(input.currentSessionId) && !input.isSessionSending && !input.attachmentsBlocked && !input.materialLimitReason && hasInput)

  // 持锁后固定请求快照并同步移交输入；新提交结束上一次连接提示，受理不明时只查原会话。
  const sendUnlocked = async (submittedDraft: string, clickedInteraction: number) => {
    if (useUIStore.getState().viewOnly) { toast("当前画布为只读，恢复编辑后可发送", "info"); return }
    if (!mounted.current || currentSessionKey.current !== sessionKey || currentScope.current !== scope || scope !== chatStorageKey('scope', input.currentProjectId, input.currentFlowId)) return
    if (!sessionKey) { toast('画布或项目会话身份尚未就绪，无法发送', 'error'); return }
    if (hasUnfinishedCancellation() || isChatInputLocked(input.currentSessionId) || input.isSessionSending) return
    if (input.attachmentsBlocked) { toast('请等待素材上传完成，或删除失败的素材', 'info'); return }
    if (input.materialLimitReason) { toast(input.materialLimitReason, 'warning'); return }
    const requestText = input.draft
    const displayText = input.draft
    if (!hasInput) return
    if (!input.currentProjectId || !input.currentFlowId) { toast('画布身份尚未就绪，无法发送', 'error'); return }
    const tabId = input.currentSessionId
    const projectId = input.currentProjectId
    const flowId = input.currentFlowId
    const insertion = captureChatInsertion(tabId, input.referenceMedia.flatMap(item => item.nodeId ? [item.nodeId] : []))
    const deps = input.museRunDeps
    const userMessageId = createUuid()
    const pendingId = `m_ai_${createUuid()}`
    currentOperation.current = userMessageId
    let cancelled = false
    const preparationController = new AbortController()
    let finishPreparation!: () => void
    const preparationDone = new Promise<void>(resolve => { finishPreparation = resolve })
    // 后续回调固定发起会话；不会写入其他画布的输入。
    const scopeIdentity = chatStorageKey('scope', projectId, flowId)
    // 仅在页面仍挂载且用户、项目、画布及会话身份未变化时继续本次异步写入。
    const isCurrent = () => currentOperation.current === userMessageId && mounted.current && currentSessionKey.current === sessionKey && currentScope.current === scopeIdentity && scopeIdentity === chatStorageKey('scope', projectId, flowId)
    // 本地提示只更新原请求，迟到回调不能覆盖下一条用户消息。
    const setSubmission = (status: ChatSubmissionState['status'], error?: string) => {
      if (isCurrent()) deps.setMessages(previous => updateChatSubmissionMessage(previous, userMessageId, status, error), tabId)
    }
    // 取消准备只打断本轮等待；共享保存的 Promise 继续由原调用方完成。
    const preparation: ChatPreparation = { cancel: () => {
      if (!cancelled) {
        cancelled = true
        setSubmission('cancelling')
        preparationController.abort()
      }
      return preparationDone
    } }
    input.preparationsRef.current.set(tabId, preparation)
    setChatConnection(tabId)
    deps.setRunning(tabId, true)
    let runStarted = false
    try {
      // 只冻结会话输入选择；已有画布节点仍沿用保存后读取真实内容的原规则。
      const submitted = structuredClone({ referenceMedia: input.referenceMedia, selectedEntities: input.selectedEntities ?? [],
        attachedDocs: input.attachedDocs, selectedSkills: input.selectedSkills, mentions: input.museMentions })
      let userMessage: ChatMessage = {
        id: userMessageId, role: 'user', ts: formatNowTime(), content: displayText,
        skills: submitted.selectedSkills.map(({ key, name }) => ({ key, name })),
        skillRefs: buildSkillRefs(displayText, submitted.selectedSkills),
        assets: buildUserAttachedAssets([...submitted.referenceMedia, ...submitted.selectedEntities.map(item => item.reference)]
          .map(item => ({ ...item, ...readChatAuditDisplay(item) }))),
        // 等待正式节点计划时仅展示附件，临时键不参与正文关联。
        museRefs: [],
        submission: { requestId: userMessageId, status: 'sending' },
      }
      // 模型参数和清单来源也必须在清空输入之前固定，后续准备只消费本次快照。
      const generationOptions = structuredClone(input.getGenerationOptions())
      const generationChecklist = input.museMode === 'agent'
        ? structuredClone(readChecklistSource(useAiChatRuntimeStore.getState().runtimeBySessionId[tabId])) : undefined
      deps.setMessages(previous => [...previous, userMessage], tabId)
      let cleared = false
      input.updateSessionRuntime(tabId, current => {
        if (inputFingerprint(current) !== submittedDraft) return current
        cleared = true
        return { ...current, draft: '', museMentions: [], manualReferences: [], selectedEntities: [], attachedDocs: [], selectedSkills: [] }
      })
      if (cleared && clickedInteraction === captureCanvasInteraction()) {
        // 只取消本次发送引用的已有节点选中；素材内容和落图仍沿用原受理边界。
        const nodeIds = new Set([...submitted.referenceMedia, ...submitted.selectedEntities.map(item => item.reference)]
          .flatMap(item => item.nodeId ? [item.nodeId] : []).concat(submitted.mentions.map(mention => mention.id)))
        const store = useRFStore.getState()
        const changes = store.nodes.filter(node => node.selected && nodeIds.has(node.id))
          .map(node => ({ id: node.id, type: 'select' as const, selected: false }))
        if (changes.length) store.onNodesChange(changes)
      }
      if (input.mode === 'compact') input.setMode('expanded')
      input.onUserMessageQueued?.()
      // 按节点身份发送前确保当前正文已落盘。
      await waitForChatPreparation(saveTextNodeChanges(submitted.referenceMedia.flatMap(item => item.kind === 'text' && item.nodeId ? [item.nodeId] : [])), preparationController.signal)
      if (cancelled || !isCurrent()) return
      const prepared = await waitForChatPreparation(prepareChatResources(submitted.referenceMedia, submitted.selectedEntities), preparationController.signal)
      if (cancelled || !isCurrent()) return
      const referenceMedia = prepared.media
      const plan = planChatReferenceNodes(referenceMedia, submitted.attachedDocs, useRFStore.getState().nodes, insertion.batch?.anchor)
      // 草稿里的上传身份只能在准备后解析；正文与无范围附件复用同一个节点。
      const mentions = resolveChatNodeMentions(submitted.mentions, plan.sourceNodeIds)
      // 仅为用户消息读取素材已有的登记状态，原始素材和待落图节点不做回写。
      const assets = buildUserAttachedAssets(referenceMedia.map(item => ({ ...item, ...readChatAuditDisplay(item) })))
      const display = {
        text: displayText, skillRefs: userMessage.skillRefs, skills: userMessage.skills, assets,
        museRefs: buildMuseRefs({ prompt: displayText, mentions, offset: 0, assets: plan?.refs ?? [] }),
      }
      userMessage = { ...userMessage,
        skills: display.skills, skillRefs: display.skillRefs, assets: display.assets, museRefs: display.museRefs,
      }
      const payload = buildChatSendRequestPayload({
        requestText, selectedSkills: submitted.selectedSkills,
        requestSessionKey: sessionKey, currentProjectId: projectId, currentFlowId: flowId,
        userMessageId,
      })
      payload.museMode = input.museMode
      if (input.museMode === 'agent') payload.generationChecklist = generationChecklist
      payload.generationOptions = generationOptions
      // Entity 与已有媒体发送完整节点；文本沿用身份引用，新上传仍要求完整回执。
      payload.museAssets = referenceMedia.flatMap((item): Record<string, unknown>[] => {
        if (item.kind !== 'entity' && item.uploadResult) return [item.uploadResult]
        if (item.kind === 'text') return []
        const id = plan?.sourceNodeIds.get(item.nodeId ? `node:${item.nodeId}` : `upload:${item.key}`)
        const node = plan?.nodes.find(candidate => candidate.id === id) ?? useRFStore.getState().nodes.find(candidate => candidate.id === id)
        if (!node) throw new Error('会话素材缺少完整画布节点')
        // 复用保存适配器读取当前结果与编辑值；单节点投影保留现有对端引用，不发送图元数据。
        if (item.nodeId) return fromReactFlowGraph({ nodes: [node], edges: [], graphId: flowId,
          name: '', viewport: { x: 0, y: 0, zoom: 1 } }).nodes
        const graphNode = node?.data.graphNode as GraphNode | undefined
        // Entity 直接发送转换节点；普通上传仍须携带完整回执，不能被误当作档案节点发送。
        if (item.kind !== 'entity' && graphNode?.source !== 'archives') throw new Error('会话素材缺少完整转换节点')
        return [graphNode!]
      })
      // 请求与展示使用同一份原始正文；引用只构造一次，副本保留两侧对象的独立性。
      payload.museRefs = structuredClone(display.museRefs)
      userMessage = { ...userMessage, museAssets: payload.museAssets }
      deps.setMessages(previous => previous.map(message => message.id === userMessageId ? userMessage : message), tabId)
      await waitForChatPreparation(saveExistingChatReferences(payload, plan.nodes, () => !cancelled && isCurrent()), preparationController.signal)
      if (cancelled || !isCurrent()) return
      if (useUIStore.getState().viewOnly) throw new Error('画布已变为只读，本次未发送')
      clearChatCancellation(sessionKey)
      // 持锁替换本次提交快照，旧运行保留至新 initial；旧提交记录不构成发送门禁。
      writePendingChatSubmission(payload, display, plan.nodes, true)
      // 必须先持久化“可能已发送”，再调用 POST；写入失败时保留原请求，禁止发出。
      updateChatSubmission(sessionKey, payload.requestId, { phase: 'posting' })
      useLiveChatRunStore.getState().startRun({
        runId: '', userMessageId, sessionKey,
      })
      runStarted = true
      if (input.preparationsRef.current.get(tabId) === preparation) input.preparationsRef.current.delete(tabId)
      const completion = runMuseCanvasTurn(deps, {
        tabId, sessionKey, runId: '', requestId: payload.requestId, userMessageId, assistantMessageId: pendingId, userMessage,
        canvasProjectId: projectId, canvasFlowId: flowId, insertion,
        isCurrent,
        // HTTP 200 清理旧错误并创建不占位的助手气泡。匹配的 initial 结束本地发送状态，等待行继续复用。
        open: (handlers, signal) => agentsChatStream(payload, { ...handlers, onOpen: () => {
          // 迟到响应头同样只属于本次请求，不能给下一轮插入旧占位消息。
          if (signal.aborted || !isCurrent() || readChatRecoveryState(sessionKey).pendingSubmission?.payload.requestId !== payload.requestId) return
          clearChatError(tabId)
          deps.setMessages(previous => [...previous.filter(message => message.id !== pendingId), {
            id: pendingId, role: 'assistant', ts: formatNowTime(), content: '', phase: 'thinking',
          }], tabId)
        } }, signal),
      })
      finishPreparation()
      await completion
    } catch (cause) {
      if (cancelled) return
      if (!isCurrent()) return
      const error = cause as ApiRequestError
      const message = cause instanceof Error ? cause.message : '发送失败'
      const uncertain = runStarted && error.code !== 'TURN_IN_PROGRESS' && (!error.status || error.status >= 500 || error.status === 408)
      // 网络提示由连接状态承接，防止恢复后残留同一条黄色错误。明确业务错误仍显示原文。
      const networkError = uncertain && (error.code === 'ERR_NETWORK' || !navigator.onLine)
      if (!networkError) showChatError(tabId, message)
      setSubmission(uncertain ? 'uncertain' : 'failed', networkError ? undefined : message)
      if (error.code === 'TURN_IN_PROGRESS') {
        deps.setRunning(tabId, true)
        deps.setMessages(previous => previous.filter(item => item.id !== pendingId), tabId)
        // 已发送内容留在消息列表；冲突只更新请求证据，不能回填旧输入或覆盖后改草稿。
        const details = error.details && typeof error.details === 'object' ? error.details as Record<string, unknown> : null
        const conflictRunId = typeof details?.runId === 'string' ? details.runId.trim() : ''
        if (conflictRunId) {
          try { updateChatSubmission(sessionKey, userMessageId, { conflictRunId }) }
          catch (failure) { deps.onRuntimeError?.(tabId, 'recoveryError', failure instanceof Error ? failure.message : '保存冲突运行失败') }
        }
        deps.reloadHistory?.(tabId, 'command-uncertain')
      } else if (runStarted && (!error.status || error.status >= 500 || error.status === 408)) {
        // 网关或网络失败也可能发生在受理之后，保留原请求身份且只查询事实。
        deps.setRunning(tabId, true)
        if (!networkError) deps.onRuntimeError?.(tabId, 'commandError', message)
        deps.reloadHistory?.(tabId, 'command-uncertain')
      } else {
        if (runStarted) {
          clearPendingChatSubmission(sessionKey, userMessageId)
          useLiveChatRunStore.getState().failRun(sessionKey)
        }
        deps.setMessages(previous => previous.filter(item => item.id !== pendingId), tabId)
        if (runStarted) deps.reloadHistory?.(tabId, 'command-uncertain')
      }
    } finally {
      if (cancelled && !runStarted) setSubmission('cancelled')
      const ownsPreparation = input.preparationsRef.current.get(tabId) === preparation
      if (ownsPreparation) input.preparationsRef.current.delete(tabId)
      if (!runStarted && ownsPreparation && isCurrent()) {
        deps.setRunning(tabId, false)
      }
      finishPreparation()
    }
  }
  // 点击时记录输入与交互身份，再申请会话锁；锁等待期间的新编辑不属于本次清空范围。
  const send = async () => {
    try {
      const submittedDraft = inputFingerprint(useAiChatRuntimeStore.getState().runtimeBySessionId[input.currentSessionId])
      const clickedInteraction = captureCanvasInteraction()
      await withChatWindowLock(chatStorageKey('submit-lock', sessionKey), async () => {
        try { await sendUnlocked(submittedDraft, clickedInteraction) }
        finally { if (currentScope.current === scope && scope === chatStorageKey('scope', input.currentProjectId, input.currentFlowId)) notifyChatCommand(sessionKey) }
      })
    }
    catch (error) { showChatError(input.currentSessionId, error instanceof Error ? error.message : '提交协调失败') }
  }
  return { send, canSendMessage, pendingSubmission, recoveryState }
}
