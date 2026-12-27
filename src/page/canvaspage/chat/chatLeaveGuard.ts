// 供项目面板的非路由动作取消未发出的聊天准备；页面销毁走组件清理。
let leaveGuard: (() => Promise<boolean>) | null = null

// 当前聊天页面注册本地准备取消回调，清理时只移除自身注册。
export function registerChatLeaveGuard(guard: () => Promise<boolean>): () => void {
  leaveGuard = guard
  return () => { if (leaveGuard === guard) leaveGuard = null }
}

// 显式切换项目或画布之前取消发送准备；没有挂载聊天时直接放行。
export async function confirmChatLeave(): Promise<boolean> {
  return leaveGuard ? leaveGuard() : true
}
