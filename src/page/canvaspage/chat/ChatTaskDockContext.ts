// 共享悬浮宿主与原消息位置，卡片动作仍由原位置的组件持有。
import { createContext } from 'react'
import type { MuseCard } from '@/api/museChatProtocol'
import { taskDockPartKey } from './chatTaskDock'

export type ChatTaskDockState = {
  checklist?: { key: string; target: HTMLDivElement | null }
  todo?: { key: string; target: HTMLDivElement | null; closing?: boolean; dismissing?: boolean }
}
// 区分独立渲染消息与任务区已经接管、当前没有可见步骤条的情况。
export const ChatTaskDockContext = createContext<ChatTaskDockState | null>(null)

// 仅为选中的原片段提供悬浮宿主，其他片段由消息气泡决定是否展示。
export function taskDockTarget(dock: ChatTaskDockState | null, messageId: string, card: MuseCard): HTMLDivElement | null {
  const slot = card.type === 'card.generation_checklist' ? dock?.checklist : card.type === 'card.todo_list' ? dock?.todo : undefined
  return slot?.key === taskDockPartKey(messageId, card) ? slot.target : null
}
