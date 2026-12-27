// 管理步骤条的操作退场和完成反馈。仅取消标记持久化，完成状态始终从当前计划派生。
import { useLayoutEffect, useState, useSyncExternalStore } from 'react'
import type { MuseResumeRequest } from '@/api/museChatProtocol'
import type { ChatMessage } from '@/stores/chatRuntimeStore'
import { chatStorageKey, readChatStorage, writeChatStorage } from './chatStorage'
import { collectDockTasks, type DockTodo } from './chatTaskDock'
import { subscribeChatWindowChanges } from './chatWindowSync'

const listeners = new Set<() => void>()
const pending = new Map<string, 'todo_list' | 'generation_checklist'>()

// 同一计划的进度可能出现在另一条消息中，不能用消息位置作为刷新后的隐藏依据。
function hiddenTodoKey(sessionId: string, runId: string, planId: string): string {
  return chatStorageKey('hidden-todo', sessionId, runId, planId)
}

// 同页点击立即通知，其他窗口只重新读取当前计划的显示标记。
function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  const unsubscribe = subscribeChatWindowChanges(listener)
  return () => { listeners.delete(listener); unsubscribe() }
}

// 完成按顺序提示、收起和淡出。直接取消或空计划动作受理后浮层、按钮区和胶囊同步退出。
const stageDuration = { visible: 800, closing: 300, fading: 200, dismissing: 160 }

// 仅对本次已显示过的计划播放退场。直接取消等待当前动作受理，生成清单取消仍立即隐藏。
export function useVisibleTodo(sessionId: string | undefined, todo: DockTodo | undefined, host: HTMLDivElement | null, actionAccepted = false) {
  const key = sessionId && todo?.runId ? hiddenTodoKey(sessionId, todo.runId, todo.card.plan_id) : undefined
  const cancellation = useSyncExternalStore(subscribe, () => key && (pending.get(key) || readChatStorage(key) === true), () => false)
  // 取消标记在请求前就已落盘，本页由 pending 区分来源，让直接取消的按钮可以显示加载状态。
  // 受理即结束等待，后续移除 pending 时不能重新开始退场计时。
  const cancelling = cancellation === 'todo_list' && !actionAccepted
  const dismissOnAccept = actionAccepted && (cancellation === 'todo_list' || !todo?.card.items.length)
  const hidden = dismissOnAccept || cancellation === 'generation_checklist' || cancellation === true
  const id = todo ? JSON.stringify([sessionId, todo.runId, todo.card.plan_id]) : undefined
  const completed = todo?.completed === true
  const [shown, setShown] = useState<{ id: string; stage: keyof typeof stageDuration; cancelling?: boolean }>()
  const stage = shown && shown.id === id ? shown.stage : undefined
  // 续接很快时，持久标记可能先于 React 受理状态生效。保留本计划的取消来源，避免跳过退场。
  const dismissing = hidden && (stage === 'dismissing' || (stage === 'visible' && (dismissOnAccept || shown?.cancelling === true)))

  useLayoutEffect(() => {
    if (hidden && !dismissing) {
      setShown(undefined)
      return
    }
    if (dismissing && id && stage !== 'dismissing') {
      setShown(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? undefined : { id, stage: 'dismissing' })
      return
    }
    if (id && !completed && !dismissing) {
      if (stage !== 'visible' || shown?.cancelling !== cancelling) setShown({ id, stage: 'visible', cancelling })
      return
    }
    if (!id || !stage) {
      // 首次读到已完成的历史卡时不挂载。新计划、取消或同计划恢复执行都会清理旧定时器。
      setShown(undefined)
      return
    }
    // 在停留结束时检查展开状态，用户已手动收起就直接淡出。
    const timer = window.setTimeout(() => {
      if (stage === 'dismissing' || stage === 'fading' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        setShown(undefined)
        return
      }
      const expanded = stage === 'visible' && host?.querySelector('[aria-expanded="true"]')
      setShown({ id, stage: expanded ? 'closing' : 'fading' })
    }, stageDuration[stage])
    return () => window.clearTimeout(timer)
  }, [id, completed, stage, host, hidden, dismissing, cancelling, shown?.cancelling])

  return {
    todo: dismissing || (!hidden && (!completed || stage)) ? todo : undefined,
    closing: dismissing || (completed && (stage === 'closing' || stage === 'fading')),
    fading: dismissing || (completed && stage === 'fading'),
    dismissing,
  }
}

// 记录取消来源以区分退场时序。清单没有 plan_id，只绑定点击当时同一轮的最新计划。
export function beginTodoCancellation(request: Extract<MuseResumeRequest, { action: 'cancel' }>, messages: ChatMessage[]) {
  if (request.card_type === 'ask_user') return
  const { todo } = collectDockTasks(messages)
  if (!todo || todo.runId !== request.run_id || (request.card_type === 'todo_list' && todo.card.action_id !== request.action_id)) return
  const key = hiddenTodoKey(request.session_id, request.run_id, todo.card.plan_id)
  if (pending.has(key) || readChatStorage(key) === true) return
  pending.set(key, request.card_type)
  listeners.forEach(listener => listener())
  let written = false
  return {
    // 通过原动作锁及身份核对后再落盘，覆盖请求在途时的刷新。
    persist() {
      if (readChatStorage(key) === true) return
      writeChatStorage(key, true)
      written = true
    },
    // 仅撤回本次未受理的隐藏；受理后即使续接失败，原步骤条也不能重现。
    finish(accepted: boolean) {
      if (written && !accepted) writeChatStorage(key, null)
      pending.delete(key)
      listeners.forEach(listener => listener())
    },
  }
}
