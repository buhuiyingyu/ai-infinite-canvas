// @vitest-environment jsdom
// 验证项目面板的聊天本地清理始终放行，不注册路由中断等待。
import React from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { confirmChatLeave } from './chatLeaveGuard'
import { useChatNavigationGuard } from './useChatNavigationGuard'

;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

// 挂载项目面板所用的离开回调，不拦截 React Router。
function Harness({ leave }: { leave: () => void }) { useChatNavigationGuard(leave); return null }

it('项目面板离开只调用本地清理并放行，卸载后移除回调', async () => {
  const root = createRoot(document.createElement('div'))
  const leave = vi.fn()
  await React.act(async () => root.render(<Harness leave={leave} />))
  expect(await confirmChatLeave()).toBe(true)
  expect(leave).toHaveBeenCalledOnce()
  await React.act(async () => root.unmount())
  expect(await confirmChatLeave()).toBe(true)
  expect(leave).toHaveBeenCalledOnce()
})

it('本地清理抛错也不阻止项目面板操作', async () => {
  const root = createRoot(document.createElement('div'))
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  await React.act(async () => root.render(<Harness leave={() => { throw new Error('清理失败') }} />))
  expect(await confirmChatLeave()).toBe(true)
  expect(warn).toHaveBeenCalledOnce()
  await React.act(async () => root.unmount())
  warn.mockRestore()
})
