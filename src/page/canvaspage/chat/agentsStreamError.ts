// 展示新协议流内错误；错误码用于诊断，不猜测未约定的枚举。
import type { MuseStreamEvent } from '@/api/museChatProtocol'

// 将服务端错误转换为用户提示，保留可用于排查的错误码。
export function formatAgentsStreamErrorMessage(payload: Extract<MuseStreamEvent, { event: 'error' }>['data']): string {
  return [payload.message || '对话流失败', payload.code ? `错误码：${payload.code}` : ''].filter(Boolean).join('\n')
}
