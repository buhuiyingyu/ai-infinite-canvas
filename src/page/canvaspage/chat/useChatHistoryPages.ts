// 向前加载历史，不读取翻页 activeRun；保护当前流内容与用户阅读位置。
import React from 'react'
import { getMemoryContext } from '@/api/memory'
import type { ChatSessionRuntimeState } from '@/stores/chatRuntimeStore'
import { chatStorageKey } from './chatStorage'
import { mapMemoryConversationItemToChatMessage } from './chatMessageRuntime'
import { protectChecklistVersions } from './museMessageParts'
import { reconcileChatJobs } from './chatJobs'

type Input = {
  tabId: string; sessionId: string; projectId: string; flowId: string
  nextCursor: string | null; hasMore: boolean; canShowHistory: boolean
  historyRevision: number
  viewportRef: React.RefObject<HTMLDivElement | null>
  shouldAutoScrollRef: React.RefObject<boolean>
  historyAnchorScrollTopRef?: React.RefObject<number | null>
  updateSessionRuntime: (id: string, update: (state: ChatSessionRuntimeState) => ChatSessionRuntimeState) => void
}

// 每个首页版本只允许一个向前请求；跟随真实视口挂载绑定翻页，切换会话或重建后的迟到页不再写入。
export function useChatHistoryPages(input: Input) {
  const [loading, setLoading] = React.useState(false)
  const [error, setError] = React.useState('')
  const epoch = React.useRef(0)
  const busy = React.useRef(false)
  const latest = React.useRef(input)
  latest.current = input
  const scope = chatStorageKey('scope', input.projectId, input.flowId)
  React.useEffect(() => {
    epoch.current++; busy.current = false; setLoading(false); setError('')
    return () => { epoch.current++; busy.current = false }
  }, [input.tabId, input.sessionId, input.historyRevision, scope])

  // 原样回传游标，前插时现有消息优先，绝不使用翻页 null 改运行状态。
  const loadOlder = React.useCallback(async () => {
    const current = latest.current
    if (busy.current || !current.hasMore || !current.nextCursor) return
    const version = epoch.current
    const identity = chatStorageKey('scope', current.projectId, current.flowId)
    // 同时核对挂载版本、会话和用户作用域，迟到页不得写入新会话。
    const isCurrent = () => epoch.current === version && latest.current.historyRevision === current.historyRevision && latest.current.tabId === current.tabId && latest.current.sessionId === current.sessionId && identity === chatStorageKey('scope', current.projectId, current.flowId)
    busy.current = true; setLoading(true); setError('')
    try {
      const page = await getMemoryContext({ sessionId: current.sessionId, cursor: current.nextCursor, size: 20 })
      if (!isCurrent()) return
      if (page.nextCursor === current.nextCursor) throw new Error('历史游标未推进，请稍后重试')
      const messages = page.items.map(mapMemoryConversationItemToChatMessage)
      const viewport = current.viewportRef.current
      const top = viewport?.getBoundingClientRect().top ?? 0
      const anchor = viewport ? Array.from(viewport.querySelectorAll<HTMLElement>('[data-chat-message-id]')).find(node => node.getBoundingClientRect().bottom > top) : undefined
      const anchorId = anchor?.dataset.chatMessageId
      const offset = anchor ? anchor.getBoundingClientRect().top - top : 0
      let applied = false
      current.updateSessionRuntime(current.tabId, state => {
        // Store 可能早于 React 重渲染更新，必须在实际写入点再次检查版本和游标。
        if (state.historyRevision !== current.historyRevision || state.historyNextCursor !== current.nextCursor) return state
        applied = true
        const existing = new Set(state.messages.map(message => message.id))
        return { ...state, messages: protectChecklistVersions([...messages.filter(message => !existing.has(message.id)), ...state.messages]),
          historyNextCursor: page.nextCursor, historyHasMore: page.hasMore }
      })
      if (!applied) return
      current.shouldAutoScrollRef.current = false
      reconcileChatJobs(messages, { canvasProjectId: current.projectId, canvasFlowId: current.flowId, sessionKey: current.sessionId })
      requestAnimationFrame(() => {
        if (!isCurrent() || !viewport || !anchorId) return
        const target = Array.from(viewport.querySelectorAll<HTMLElement>('[data-chat-message-id]')).find(node => node.dataset.chatMessageId === anchorId)
        if (target) {
          const nextTop = viewport.scrollTop + target.getBoundingClientRect().top - viewport.getBoundingClientRect().top - offset
          // 程序恢复也触发 scroll，自动滚动层必须识别本次阅读锚点。
          if (current.historyAnchorScrollTopRef) current.historyAnchorScrollTopRef.current = nextTop
          viewport.scrollTop = nextTop
        }
      })
    } catch (cause) {
      if (isCurrent()) setError(cause instanceof Error ? cause.message : '加载更早历史失败')
    } finally {
      if (isCurrent()) { busy.current = false; setLoading(false) }
    }
  }, [])
  // Portal 挂载通知会触发控制器重渲染，必须同时为新的 DOM 视口绑定顶部翻页。
  const viewport = input.viewportRef.current
  React.useEffect(() => {
    if (!input.canShowHistory || !viewport) return
    // 顶部滚动触发下一页；失败时等待用户明确重试，不形成自动请求循环。
    const onScroll = () => { if (viewport.scrollTop <= 60 && !error) void loadOlder() }
    viewport.addEventListener('scroll', onScroll, { passive: true })
    return () => viewport.removeEventListener('scroll', onScroll)
  }, [input.canShowHistory, input.tabId, input.hasMore, viewport, error, loadOlder])
  return { loading, error, hasMore: input.hasMore, loadOlder }
}
