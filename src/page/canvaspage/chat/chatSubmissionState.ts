// 管理当前窗口的发送提示和可取消等待；不改变服务端消息或中止共享保存。
import type { ChatMessage } from '@/stores/chatRuntimeStore'

export type ChatSubmissionState = {
  requestId: string
  status: 'sending' | 'cancelling' | 'cancelled' | 'failed' | 'uncertain' | 'cancel-unknown' | 'sync-failed'
  error?: string
}

// 气泡更换服务端身份后仍按原请求更新；未命中时不创建另一轮的消息。
export function updateChatSubmissionMessage(messages: ChatMessage[], requestId: string, status: ChatSubmissionState['status'], error?: string): ChatMessage[] {
  return messages.map(message => message.submission?.requestId === requestId
    ? { ...message, submission: { requestId, status, ...(error ? { error } : {}) } } : message)
}

// 只终止本次等待，共享工作继续完成；同时消费迟到拒绝，防止取消后出现未处理异常。
export function waitForChatPreparation<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    // 用户取消由发送入口收尾，不作为保存失败展示。
    const abort = () => reject(new DOMException('本次发送已取消', 'AbortError'))
    if (signal.aborted) abort()
    else signal.addEventListener('abort', abort, { once: true })
    work.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort))
  })
}
