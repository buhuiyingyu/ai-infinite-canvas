// 按 Todo 真实步骤和人工停点状态生成胶囊摘要，不推断固定创作阶段或生成清单关系。
import type { MuseTodoCard } from '@/api/museChatProtocol'

type TodoProgressInput = Pick<MuseTodoCard, 'items' | 'status' | 'waiting_ids' | 'read_only'>
export type TodoProgressSummary = {
  label: string
  state: 'pending' | 'running' | 'waiting' | 'completed' | 'stopped'
  currentItemId?: string
}

// point 是停点序号而非数组下标；当前步骤仅取真实进行中项，待确认项按 waiting_ids 定位。
export function getTodoProgressSummary({ items, status, waiting_ids, read_only }: TodoProgressInput): TodoProgressSummary {
  const index = items.findIndex(item => item.status === 'in_progress')
  const completed = items.filter(item => item.status === 'completed').length
  const count = items.length
  if (status === 'cancelled') return { state: 'stopped', label: count ? `计划已取消 · 已完成 ${completed}/${count}` : '计划已取消' }
  if (status === 'awaiting' && !read_only) return {
    state: 'waiting',
    label: index >= 0 ? `Step ${index + 1} / ${count} · 待确认计划` : count ? `待确认计划 · 共 ${count} 步` : '待确认计划',
    currentItemId: index >= 0 ? items[index].id : items.find(item => item.status === 'pending' && waiting_ids?.includes(item.id))?.id,
  }
  if (index >= 0) return { state: 'running', label: `Step ${index + 1} / ${count} · ${items[index].content}`, currentItemId: items[index].id }
  if (count && completed === count) return { state: 'completed', label: `已完成 ${completed}/${count}` }
  if (items.some(item => item.status === 'abandoned')) return { state: 'stopped', label: `已终止 · 已完成 ${completed}/${count}` }
  if (completed) return { state: 'pending', label: `待继续 · 已完成 ${completed}/${count}` }
  return { state: 'pending', label: `待开始 · 共 ${count} 步` }
}
