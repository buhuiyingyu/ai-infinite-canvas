// 从原消息派生悬浮任务候选与位置身份，不改写消息、动作或任务状态。
import type { MuseCard, MuseGenerationChecklist, MuseTodoCard } from '@/api/museChatProtocol'
import type { ChatMessage } from '@/stores/chatRuntimeStore'
import { lastAskBoundary } from './askUserPrompt'
import { isChecklistActionable } from './chatChecklistState'
import { getTodoProgressSummary } from './todoProgress'

export type DockTask<T extends MuseGenerationChecklist | MuseTodoCard> = { key: string; card: T; active: boolean; runId?: string }
export type DockTodo = DockTask<MuseTodoCard> & { completed: boolean }

// 同一业务卡在不同消息或不同版本中仍有独立位置，悬浮时只迁移被选中的原片段。
export function taskDockPartKey(messageId: string, card: MuseCard): string {
  return JSON.stringify([messageId, card.part_index, card.type,
    card.type === 'card.generation_checklist' ? [card.checklist_id, card.version] : card.type === 'card.todo_list' ? card.plan_id : card.action_id])
}

// 只有最近一次有效发言后的待确认清单可以悬浮，步骤条仍从整个会话选取最新计划。
export function collectDockTasks(messages: ChatMessage[]): {
  checklists: DockTask<MuseGenerationChecklist>[]; todo?: DockTodo
} {
  const checklists = new Map<string, DockTask<MuseGenerationChecklist>>()
  const boundary = lastAskBoundary(messages)
  let latestTodo: { message: ChatMessage; card: MuseTodoCard } | undefined
  for (const [index, message] of messages.entries()) for (const card of message.parts ?? []) {
    if (card.type === 'card.generation_checklist') {
      const previous = checklists.get(card.checklist_id)
      if (previous && previous.card.version > card.version) continue
      // 旧清单仍参与版本比较，防止迟到的低版本重新悬浮。
      const active = index > boundary && isChecklistActionable(card) && Boolean(message.runId)
      checklists.delete(card.checklist_id)
      checklists.set(card.checklist_id, { key: taskDockPartKey(message.id, card), card, active, runId: message.runId })
    } else if (card.type === 'card.todo_list') {
      // 只比较原消息位置，旧计划迟到更新或前插历史不会改变最新计划；同一消息取最大的 part_index。
      if (!latestTodo || latestTodo.message !== message || card.part_index > latestTodo.card.part_index) latestTodo = { message, card }
    }
  }
  let todo: DockTodo | undefined
  if (latestTodo) {
    const { message, card } = latestTodo
    // 没有步骤时也为待确认按钮保留入口，所属轮次缺失时由卡片禁用按钮。
    const hasPendingAction = card.status === 'awaiting' && !card.read_only && Boolean(card.action_id && card.actions?.length)
    if (card.status !== 'cancelled' && (card.items.length || hasPendingAction)) {
      const state = getTodoProgressSummary(card).state
      todo = { key: taskDockPartKey(message.id, card), card, runId: message.runId,
        completed: state === 'completed', active: !card.read_only && state !== 'completed' && state !== 'stopped' }
    }
  }
  return { checklists: [...checklists.values()].reverse().filter(task => task.active), todo }
}
