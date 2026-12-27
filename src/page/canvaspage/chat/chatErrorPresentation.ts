// 聊天错误的展示边界：服务端消息原样作为文本展示，不静默过滤业务错误。
import { useAiChatRuntimeStore } from '@/stores/chatRuntimeStore'

// 错误通知的来源分类，用于提示去重；不对应 Store 字段。
export type ChatRuntimeErrorSource = 'historyLoadError' | 'connectionError' | 'commandError' | 'recoveryError'

// 在发起操作的当前会话展示错误原文；相同文本去重，空消息和旧会话回执忽略。
export function showChatError(sessionId: string, message: string): void {
  const store = useAiChatRuntimeStore.getState()
  if (!message || !sessionId || store.currentSessionId !== sessionId) return
  store.updateSessionRuntime(sessionId, current => current.errorNotice === message ? current : { ...current, errorNotice: message })
}

// 成功受理当前会话的新消息或答卡后清除错误，不影响消息历史及输入草稿。
export function clearChatError(sessionId: string): void {
  const store = useAiChatRuntimeStore.getState()
  if (!sessionId || store.currentSessionId !== sessionId) return
  store.updateSessionRuntime(sessionId, current => current.errorNotice === undefined ? current : { ...current, errorNotice: undefined })
}
