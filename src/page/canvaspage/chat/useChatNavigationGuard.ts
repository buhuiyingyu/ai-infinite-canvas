// 项目面板操作前取消未发出的聊天准备；路由导航不等待会话任务。
import React from 'react'
import { registerChatLeaveGuard } from './chatLeaveGuard'

// 项目面板操作只取消发送准备；操作失败时保留当前 SSE，清理失败也不阻止项目操作。
export function useChatNavigationGuard(leave: () => void): void {
  const leaveRef = React.useRef(leave)
  leaveRef.current = leave
  React.useEffect(() => registerChatLeaveGuard(async () => {
    try { leaveRef.current() }
    catch (error) { console.warn('[ai-chat] 离开时清理本地连接失败', error) }
    return true
  }), [])
}
