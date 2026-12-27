// 管理本窗口会话连接提示和单次订阅的等待、离线与清理。这里只调度连接，不提交用户命令。
import { useAiChatRuntimeStore, type ChatConnectionPhase } from '@/stores/chatRuntimeStore'

export const chatReconnectDelays = [0, 2000, 5000] as const

// 网络事件可能在 React 重渲染前连续到达，始终读取当前会话的最新阶段。
export function chatConnectionPhase(sessionId: string) {
  return useAiChatRuntimeStore.getState().runtimeBySessionId[sessionId]?.connectionPhase
}

// 只更新仍存在的会话，不覆盖输入、历史和业务错误。
export function setChatConnection(sessionId: string, phase?: ChatConnectionPhase) {
  useAiChatRuntimeStore.getState().updateSessionRuntime(sessionId, current =>
    current.connectionPhase === phase ? current : { ...current, connectionPhase: phase })
}

// 每个控制柄只启动一次连接。退避中离线时撤销计时，联网后立即启动，停止和卸载统一由信号清理。
export function scheduleChatStream(sessionId: string, signal: AbortSignal, delay: number,
  start: () => void, disconnected: () => void) {
  let timer: ReturnType<typeof setTimeout> | undefined
  let started = false
  // 同一时间只保留一个联网监听或计时器，防止在线通知与延时回调各开一条流。
  const clear = () => {
    clearTimeout(timer)
    window.removeEventListener('online', connect)
  }
  // 已开始的连接由原轮释放，尚在排队的连接不消耗重试次数。
  const offline = () => {
    if (started) { disconnected(); return }
    clear()
    setChatConnection(sessionId, 'offline')
    window.addEventListener('online', connect, { once: true, signal })
  }
  // 恢复网络只允许启动读取事件的请求，原始发送不进入此调度器。
  function connect() {
    if (started || signal.aborted) return
    if (!navigator.onLine) { offline(); return }
    started = true
    clear()
    setChatConnection(sessionId, 'reconnecting')
    start()
  }
  signal.addEventListener('abort', clear, { once: true })
  window.addEventListener('offline', offline, { signal })
  if (!navigator.onLine) offline()
  else if (delay) {
    setChatConnection(sessionId, 'reconnecting')
    timer = setTimeout(connect, delay)
  } else connect()
}
