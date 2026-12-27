// 三卡动作统一持锁提交，后续发言结束旧问询和生成清单交互，步骤计划仍按原卡操作。
import React from 'react'
import { resumeAgentsChatRun } from '@/api/chat'
import { useAiChatRuntimeStore } from '@/stores/chatRuntimeStore'
import { showChatError, clearChatError } from './chatErrorPresentation'
import { hasChatCancellation } from './chatCancellation'
import { writeActiveChatRunPointer } from './chatRunRecovery'
import { attachMuseCanvasActiveRun, type ChatRecoveryReason, type MuseCanvasRunControl, type MuseCanvasRunDeps } from './museCanvasRun'
import { chatStorageKey, readChatStorage, writeChatStorage } from './chatStorage'
import { notifyChatCommand, withChatWindowLock } from './chatWindowSync'
import { museActionKey, type MuseAction, type MuseActionState } from './MuseToolPartCard'
import { isMuseCard } from './museMessageParts'
import { validateAskAnswers } from './askUserQuestions'
import { lastAskBoundary } from './askUserPrompt'
import { isChecklistFullySent, isChecklistItemSending, selectedChecklistItems } from './chatChecklistState'
import { assertChecklistSaved, restoreSelectedChecklistNodes } from './chatChecklistCanvas'
import { useUIStore } from '@/stores/uiStore'
import { findBlockingChatCancellation } from './chatCancellationState'
import { beginTodoCancellation } from './chatTodoVisibility'
type Input = {
  currentSessionId: string; effectiveChatSessionKey: string; currentProjectId: string; currentFlowId: string
  commandScopeRef: React.RefObject<string>; commandsMounted: React.RefObject<boolean>
  museRunControlRef: React.RefObject<Map<string, MuseCanvasRunControl>>; museRunDeps: MuseCanvasRunDeps
  recoveryRef: React.RefObject<(tabId: string, reason?: ChatRecoveryReason) => void>
}
// 持锁核对原卡及问询、生成清单所在位置，取消计划时同步隐藏步骤条，受理后保留动作锁。
export function useChatAskSubmission(input: Input) {
  const [states, setStates] = React.useState<Record<string, MuseActionState>>({})
  const locks = React.useRef(new Set<string>())
  // 固定原卡身份并持锁提交；断网交由连接提示和历史查询处理，不重复提交动作。
  const submit = async ({ messageId, partIndex, request }: MuseAction) => {
    const { currentSessionId: sessionId, currentProjectId, currentFlowId } = input
    const scope = input.commandScopeRef.current
    const key = museActionKey(sessionId, request.run_id, request.action_id)
    // 异步结果只更新仍挂载且仍属于当前画布的原会话。
    const isCurrent = () => input.commandsMounted.current && scope === input.commandScopeRef.current
      && scope === chatStorageKey('scope', currentProjectId, currentFlowId)
      && useAiChatRuntimeStore.getState().currentSessionId === sessionId
    if (locks.current.has(key) || !isCurrent() || request.session_id !== sessionId) return
    locks.current.add(key)
    let todoCancellation: ReturnType<typeof beginTodoCancellation>
    setStates(current => ({ ...current, [key]: 'submitting' }))
    let submitted = false
    let accepted = false
    try {
      if (request.action === 'cancel' && request.card_type !== 'ask_user') {
        todoCancellation = beginTodoCancellation(request, useAiChatRuntimeStore.getState().runtimeBySessionId[sessionId].messages)
      }
      await withChatWindowLock(chatStorageKey('submit-lock', sessionId), async () => {
        await withChatWindowLock(chatStorageKey('control-lock', sessionId), async () => {
          const receiptKey = chatStorageKey('answered', sessionId, request.run_id, request.action_id)
          // 保存可能等待其他写入，前后都要重新读取会话、清单版本、选择和画布独立提交状态。
          const requireCurrentCard = () => {
            if (!isCurrent() || hasChatCancellation(sessionId) || findBlockingChatCancellation(sessionId, request.run_id)) throw new Error('会话状态已变化，请核对最新卡片')
            const state = useAiChatRuntimeStore.getState()
            if (state.transitioning || state.runningSessionIds[sessionId]) throw new Error('当前操作尚未结束')
            const runtime = state.runtimeBySessionId[sessionId]
            const index = runtime.messages.findIndex(message => message.id === messageId && message.runId === request.run_id)
            const card = runtime.messages[index]?.parts?.find(part => part.part_index === partIndex)
            if (!card || !isMuseCard(card) || card.type !== 'card.' + request.card_type || card.status !== 'awaiting'
              || ((card.type === 'card.ask_user' || card.type === 'card.generation_checklist') && index < lastAskBoundary(runtime.messages))
              || card.read_only || card.action_id !== request.action_id || !card.actions?.some(item => item.action === request.action)) throw new Error('卡片已失效，请核对最新状态')
            // 等待会话锁期间可能已在画布独立发送，不能再提交旧选择或取消已全部受理的清单。
            if (card.type === 'card.generation_checklist' && (isChecklistFullySent(card) || card.items.some(item => isChecklistItemSending(item)))) {
              throw new Error('画布任务状态已变化，请核对最新清单')
            }
            if (card.type === 'card.ask_user' && request.card_type === 'ask_user' && request.action === 'submit') {
              const error = validateAskAnswers(card, request.data.answers)
              if (error) throw new Error(error)
            }
            if (card.type === 'card.generation_checklist' && request.card_type === 'generation_checklist' && request.action === 'submit') {
              const selected = selectedChecklistItems(card, runtime)
              if (runtime.messages.some(message => message.parts?.some(part => part.type === card.type && part.checklist_id === card.checklist_id && part.version > card.version))) throw new Error('清单版本已失效')
              if (card.version !== request.data.version || card.checklist_id !== request.data.checklist_id || selected.length !== request.data.selected_item_ids.length || !request.data.selected_item_ids.length || request.data.selected_item_ids.length > 100
                || new Set(request.data.selected_item_ids).size !== request.data.selected_item_ids.length
                || request.data.selected_item_ids.some(id => !selected.includes(id))) throw new Error('清单选择已变化，请重新核对')
            }
            if (readChatStorage(receiptKey) !== null) throw new Error('此动作已提交，请核对最新卡片')
            return card
          }
          const card = requireCurrentCard()
          if (card.type === 'card.generation_checklist' && request.card_type === 'generation_checklist' && request.action === 'submit') {
            const selected = request.data.selected_item_ids
            const scope = { canvasProjectId: currentProjectId, canvasFlowId: currentFlowId }
            restoreSelectedChecklistNodes(card, selected, scope)
            if (useUIStore.getState().isDirty) {
              const save = (window as Window & { silentSaveProject?: () => Promise<void> }).silentSaveProject
              if (!save) throw new Error('画布保存尚未就绪，请稍后确认')
              await save()
            }
            const latest = requireCurrentCard()
            if (latest.type !== 'card.generation_checklist') throw new Error('生成清单已失效')
            assertChecklistSaved(latest, selected, scope)
          }
          input.museRunDeps.setRunning(sessionId, true)
          todoCancellation?.persist()
          submitted = true
          const result = await resumeAgentsChatRun(request)
          // 即使用户已切换会话，也按原请求的受理结果收尾，不向新会话回写。
          accepted = result.accepted
          if (!isCurrent()) return
          if (!accepted) throw new Error('提交未被接受')
          setStates(current => ({ ...current, [key]: 'accepted' }))
          clearChatError(sessionId)
          if (!writeChatStorage(receiptKey, { accepted: true })) throw new Error('操作已受理，本地回执保存失败，请核对运行')
          writeActiveChatRunPointer({ sessionKey: sessionId, runId: request.run_id,
            canvasProjectId: currentProjectId, canvasFlowId: currentFlowId, updatedAt: Date.now() })
        })
        if (!isCurrent()) return
        input.museRunControlRef.current.get(sessionId)?.detach()
        await attachMuseCanvasActiveRun(input.museRunDeps, { tabId: sessionId, sessionKey: sessionId,
          activeRun: { runId: request.run_id, waiting: false, pendingAsk: false },
          history: useAiChatRuntimeStore.getState().runtimeBySessionId[sessionId].messages,
          canvasProjectId: currentProjectId, canvasFlowId: currentFlowId, isCurrent })
      })
    } catch (error) {
      if (!isCurrent()) return
      if (!accepted) setStates(current => { const next = { ...current }; delete next[key]; return next })
      if (!submitted || (navigator.onLine && (error as { code?: string })?.code !== 'ERR_NETWORK')) {
        showChatError(sessionId, error instanceof Error ? error.message : '提交失败')
      }
      // 已发请求的失败和失效动作都先恢复服务端事实，不自动重发。
      if (submitted) input.recoveryRef.current(sessionId, 'command-uncertain')
      else if (!useAiChatRuntimeStore.getState().runningSessionIds[sessionId]
        && !useAiChatRuntimeStore.getState().transitioning) input.recoveryRef.current(sessionId, 'state-changed')
    } finally {
      todoCancellation?.finish(accepted)
      locks.current.delete(key)
      if (isCurrent()) notifyChatCommand(sessionId)
    }
  }
  return { actionStates: states, submitMuseAction: submit }
}
