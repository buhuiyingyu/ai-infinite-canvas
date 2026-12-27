// 使用浏览器原生锁协调同源窗口；存储事件仅作为通知，数据始终重新读取并校验。
import { chatStorageKey, writeChatStorage } from './chatStorage'

// 排队用于短暂存储事务；用户命令不排队，避免稍后意外执行旧点击。
export async function withChatWindowLock<T>(key: string, action: () => Promise<T> | T, wait = false): Promise<T> {
  if (!navigator.locks) throw new Error('当前环境不支持多窗口协调，请使用 HTTPS 或本机地址及现代浏览器')
  return navigator.locks.request(key, { ifAvailable: !wait }, lock => {
    if (!lock) throw new Error('其他窗口正在处理此操作，请核对状态后重试')
    return action()
  })
}

// 观察窗口仅在没有提交持有者时更新恢复记录；忙碌时跳过，由原提交窗口写入真实身份。
export async function withChatRecoveryWrite(sessionKey: string, action: () => void): Promise<void> {
  if (!navigator.locks) throw new Error('当前环境不支持多窗口协调，请使用 HTTPS 或本机地址及现代浏览器')
  await navigator.locks.request(chatStorageKey('submit-lock', sessionKey), { ifAvailable: true }, lock => {
    if (lock) action()
  })
}

// 发布命令完成通知，不携带输入、令牌或服务端事实；其他窗口自行查询历史。
export function notifyChatCommand(sessionKey: string): void {
  writeChatStorage(chatStorageKey('command', sessionKey), crypto.randomUUID())
}

// 监听其他窗口的持久化变更；默认聚焦时补读本地状态，历史恢复可关闭聚焦通知以免重复请求。
export function subscribeChatWindowChanges(onChange: (key: string | null) => void, { refreshOnFocus = true }: { refreshOnFocus?: boolean } = {}): () => void {
  // 不采用事件附带的旧值，消费者重新读取存储中的最新记录。
  const onStorage = (event: StorageEvent) => {
    if (event.storageArea === localStorage && (!event.key || event.key.startsWith('muse.chat.v4:'))) onChange(event.key)
  }
  // 前台窗口恢复时重新核对本作用域，不能把焦点事件作为提交动作。
  const onFocus = () => onChange(null)
  window.addEventListener('storage', onStorage)
  if (refreshOnFocus) window.addEventListener('focus', onFocus)
  return () => { window.removeEventListener('storage', onStorage); window.removeEventListener('focus', onFocus) }
}
