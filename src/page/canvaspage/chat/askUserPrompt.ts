// 按用户消息的先后顺序区分待答问询和只供回看的问询。
import type { MuseAskCard } from '@/api/museChatProtocol'
import type { ChatMessage } from '@/stores/chatRuntimeStore'
export type PendingAskUserState = MuseAskCard & { sourceMessageId: string; runId: string }

// 新消息入列即结束此前问询。受理前明确失败或取消的本地气泡仍留在列表，但不阻止继续作答。
export function lastAskBoundary(messages: ChatMessage[]): number {
  for (let index = messages.length - 1; index >= 0; index--) {
    const { role, id, submission } = messages[index]
    if (role !== 'user') continue
    if (submission?.requestId === id && (submission.status === 'failed' || submission.status === 'cancelled')) continue
    return index
  }
  return -1
}

// 只在最新用户消息之后查找待答卡片，动作已受理时不等待服务端终态才清除输入提示。
export function recoverPendingAskUserStateFromMessages(messages: ChatMessage[], accepted?: (runId: string, actionId: string) => boolean): PendingAskUserState | null {
  const boundary = lastAskBoundary(messages)
  for (let index = messages.length - 1; index > boundary; index--) {
    const message = messages[index]
    for (const part of [...(message.parts ?? [])].reverse()) {
      if (part.type === 'card.ask_user' && part.status === 'awaiting' && !part.read_only && part.action_id && part.actions?.length
        && message.runId && !accepted?.(message.runId, part.action_id))
        return { ...part, sourceMessageId: message.id, runId: message.runId }
    }
  }
  return null
}
