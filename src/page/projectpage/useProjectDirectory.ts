// 全部项目页的三个目录共用搜索防抖、请求失效和游标续页逻辑。
import React from 'react'
import type { AgentConversationPage } from '@/api/agentConversations'
import type { ProjectPageResponse } from '@/api/projects'
import { resolveErrorMessage } from '@/lib/projects/projectError'

// 在接口每次最多 20 项的限制内，三个页签按三列排满六行，首批为新建卡片留一格。
export function getProjectPageSize(cursor?: string) {
  return cursor ? 18 : 17
}

type Page = ProjectPageResponse['data'] | AgentConversationPage

// 项目直接返回下一页游标，会话只有 has_more 为真时才允许继续读取。
function nextCursor(page: Page) {
  return 'nextCursor' in page ? page.nextCursor : page.has_more ? page.next_cursor : null
}

type Options<P extends Page> = {
  userId: string | undefined
  keyword: string
  readPage: (cursor?: string, signal?: AbortSignal) => Promise<P>
  itemId: (item: P['items'][number]) => string
  kind: 'project' | 'conversation'
  enabled?: boolean
  reloadVersion?: number
}

// 调用方按当前搜索条件稳定提供 readPage。目录切换、用户变化或写操作刷新都会让旧响应失效。
export function useProjectDirectory<P extends Page>({
  userId, keyword, readPage, itemId, kind, enabled = true, reloadVersion = 0,
}: Options<P>) {
  type Item = P['items'][number]
  const [items, setItems] = React.useState<Item[]>([])
  const [cursor, setCursor] = React.useState<string | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [loadingMore, setLoadingMore] = React.useState(false)
  const [error, setError] = React.useState('')
  const [moreError, setMoreError] = React.useState('')
  const requestVersion = React.useRef(0)

  // 项目改名或删除后的首屏回查也要同时替换列表和游标。
  const replacePage = React.useCallback((page: P) => {
    setItems(page.items)
    setCursor(nextCursor(page))
  }, [])

  React.useEffect(() => {
    const version = ++requestVersion.current
    setItems([])
    setCursor(null)
    setLoading(enabled)
    if (!enabled) return
    const controller = new AbortController()
    setLoadingMore(false)
    setError('')
    setMoreError('')
    // 非空搜索等待 800ms，清空时下一轮立即请求，保留卸载前取消定时器的机会。
    const timer = window.setTimeout(() => {
      readPage(undefined, controller.signal)
        .then(page => {
          if (version === requestVersion.current) replacePage(page)
        })
        .catch((cause: unknown) => {
          if (version !== requestVersion.current || controller.signal.aborted) return
          // 项目保留新建卡片，会话列表沿用可见的错误面板。
          if (kind === 'project') console.error(resolveErrorMessage(cause, '项目列表加载失败'))
          else setError(cause instanceof Error ? cause.message : '会话列表加载失败')
        })
        .finally(() => {
          if (version === requestVersion.current) setLoading(false)
        })
    }, keyword ? 800 : 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
      requestVersion.current++
    }
  }, [enabled, kind, userId, keyword, readPage, reloadVersion, replacePage])

  // 只剔除与已展示条目重复的 ID，保留本页的服务端顺序；失败时保留旧列表和重试游标。
  const loadMore = async () => {
    if (!cursor || loading || loadingMore) return
    const version = requestVersion.current
    setLoadingMore(true)
    setMoreError('')
    try {
      const page = await readPage(cursor)
      if (version !== requestVersion.current) return
      const next = nextCursor(page)
      if (next === cursor) throw new Error(kind === 'project' ? '项目列表游标未推进' : '会话列表游标未推进')
      setItems(previous => {
        const existing = new Set(previous.map(itemId))
        return [...previous, ...page.items.filter(item => !existing.has(itemId(item)))]
      })
      setCursor(next)
    } catch (cause) {
      if (version !== requestVersion.current) return
      setMoreError(kind === 'project'
        ? resolveErrorMessage(cause, '加载更多项目失败，请重试')
        : cause instanceof Error ? cause.message : '加载更多会话失败')
    } finally {
      if (version === requestVersion.current) setLoadingMore(false)
    }
  }

  return { items, setItems, replacePage, loading, error,
    pagination: { hasMore: Boolean(cursor), hasItems: items.length > 0, loadingMore, error: moreError, onLoadMore: loadMore } }
}
