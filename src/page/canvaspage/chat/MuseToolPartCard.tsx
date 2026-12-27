// 三张独立卡片共用动作上下文；普通工具活动由独立展示组件承担。
import { createContext, useContext, useState } from 'react'
import { createPortal } from 'react-dom'
import { Button } from '@/components/AppButton'
import type { MuseCard, MuseResumeRequest } from '@/api/museChatProtocol'
import { AskUserQuestionsCard } from './AskUserPendingCard'
import { AskUserSummaryCard } from './AskUserSummaryCard'
import { TodoProgressCard } from './TodoProgressCard'
import { GenerationChecklistCard } from './GenerationChecklistCard'
import { ChatTaskDockContext, taskDockTarget } from './ChatTaskDockContext'
import { isChatIdentity } from './chatRecoveryData'
import type { ChatDisclosure } from './useChatDisclosures'
export type MuseAction = { messageId: string; partIndex: number; request: MuseResumeRequest }
export type MuseActionState = 'submitting' | 'accepted'
export const MuseActionContext = createContext<{ sessionId: string; activeRunId?: string; busy?: boolean;
  states: Record<string, MuseActionState>; submit: (action: MuseAction) => Promise<void> } | null>(null)
// 同一服务端动作的本地状态按会话和所属轮次隔离。
export function museActionKey(sessionId: string, runId: string, actionId: string): string { return JSON.stringify([sessionId, runId, actionId]) }
// 按原消息派发六字段动作，向 Todo 浮层传递本次点击的加载状态及所属停点。
export function MuseToolPartCard({ part, messageId, runId, hasLaterUserMessage, stopped = false, loadingPaused = false, disclosure }: {
  hasLaterUserMessage?: boolean
  part: MuseCard; messageId: string; runId: string; stopped?: boolean; loadingPaused?: boolean; disclosure?: ChatDisclosure
}) {
  const context = useContext(MuseActionContext)
  const dock = useContext(ChatTaskDockContext)
  const [clicked, setClicked] = useState<MuseResumeRequest['action']>()
  const [checklistSubmission, setChecklistSubmission] = useState<{ actionId: string; selected: string[] }>()
  const state = part.action_id && context ? context.states[museActionKey(context.sessionId, runId, part.action_id)] : undefined
  const awaitingAction = !stopped && part.status === 'awaiting' && !part.read_only && Boolean(part.action_id && context)
  const actionable = awaitingAction && (part.type === 'card.todo_list' ? isChatIdentity(runId) : Boolean(runId))
  const disabled = !actionable || context?.busy || Boolean(state)
  const canSubmit = actionable && part.actions?.some(item => item.action === 'submit')
  const canCancel = actionable && part.actions?.some(item => item.action === 'cancel')
  // 仅提交当前卡片明示的动作，继续沿用所属消息的轮次和当前停点的动作标识。
  const submit = (action: MuseResumeRequest['action'], data: MuseResumeRequest['data']) => {
    if (disabled || !context || !part.action_id || !part.actions?.some(item => item.action === action)) return
    setClicked(action)
    // 受理后的原节点可能先取得 Job；保留发送时的授权项，避免锁定期间被节点过滤成零项。
    if (part.type === 'card.generation_checklist' && action === 'submit' && 'selected_item_ids' in data) {
      setChecklistSubmission({ actionId: part.action_id, selected: [...data.selected_item_ids] })
    }
    void context.submit({ messageId, partIndex: part.part_index, request: {
      session_id: context.sessionId, run_id: runId, action_id: part.action_id,
      card_type: part.type.slice(5), action, data,
    } as MuseResumeRequest })
  }
  const submitting = state === 'submitting' && clicked === 'submit'
  const cancelling = state === 'submitting' && clicked === 'cancel'
  if (part.type === 'card.ask_user') {
    // 提交和取消共用受理状态。重开抽屉时点击状态已丢失，只有同一动作已提交的答案可用于回看。
    const submitted = state === 'accepted' && (clicked === 'submit' || (!clicked && disclosure?.askRecord?.answers !== undefined))
    const history = part.status === 'answered' ? 'record'
      : part.status === 'cancelled' ? 'unanswered'
      : submitted ? 'submitted'
      : state === 'accepted' || hasLaterUserMessage ? 'unanswered' : undefined
    if (!actionable && !history) return <AskUserSummaryCard ask={part} />
    // 保持原表单的组件身份，新消息受理前失败时仍可恢复草稿。
    return <AskUserQuestionsCard ask={part} history={history} disclosure={disclosure}
      disabled={disabled} submitting={submitting} cancelling={cancelling}
      onCancel={canCancel ? () => submit('cancel', {}) : undefined} onSubmit={canSubmit ? answers => submit('submit', { answers }) : undefined} />
  }
  // 单纯的权限变化不触发浮层收起。
  const todoActions = part.type === 'card.todo_list' && awaitingAction && state !== 'accepted' ? part.actions : undefined
  const target = taskDockTarget(dock, messageId, part)
  // 清单自己迁移 DOM，保留记录悬浮位置的组件实例。
  if (part.type === 'card.generation_checklist') return <GenerationChecklistCard dockTarget={target} card={part} messageId={messageId} disabled={disabled} loadingPaused={loadingPaused}
    hasLaterUserMessage={hasLaterUserMessage}
    actionState={state} pendingAction={clicked === 'continue' ? undefined : clicked} submittedSelection={state && clicked === 'submit' && checklistSubmission && checklistSubmission.actionId === part.action_id ? checklistSubmission.selected : undefined}
    submitting={submitting} cancelling={cancelling} onCancel={canCancel ? () => submit('cancel', {}) : undefined}
    onConfirm={canSubmit ? selected => submit('submit', { checklist_id: part.checklist_id, version: part.version, selected_item_ids: selected }) : undefined} />
  const content = <TodoProgressCard open={disclosure?.open} onOpenChange={disclosure?.onOpenChange} automatic={disclosure?.automatic}
      actionKey={JSON.stringify([context?.sessionId, runId, part.plan_id, part.action_id])} submitting={state === 'submitting' && Boolean(clicked)}
      items={part.items} status={part.status} waiting_ids={part.waiting_ids} read_only={part.read_only} loadingPaused={loadingPaused}
      footer={todoActions?.length ? <div className="flex justify-end gap-2">
        {todoActions.map(({ action, label }) => {
          const primary = action === 'submit' || action === 'continue'
          return <Button key={action} size="sm" variant={primary ? 'default' : 'outline'}
            className={primary ? 'bg-linear-to-r from-[#ff4f87] to-[#ff876e] text-white' : ''}
            disabled={disabled} loading={state === 'submitting' && clicked === action} onClick={() => submit(action, {})}>{label}</Button>
        })}
      </div> : null} />
  return target ? createPortal(content, target) : content
}
