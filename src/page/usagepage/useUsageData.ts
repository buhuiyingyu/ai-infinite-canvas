// 独立加载不限时间的筛选项与当前条件明细，取消过期明细请求。
import { useEffect, useState } from 'react'
import { getUsageConsumptions, getUsageFilters, type UsageFilters, type UsagePageData, type UsagePageQuery } from '@/api/usage'

export type UsageResult<T> = { data: T; error: null } | { data: null; error: string }
type QueryResult<Q, T> = { query: Q; result: UsageResult<T> }

// 筛选项只在挂载或重试时读取；日期变化保留其结果，旧明细不能覆盖新查询。
export function useUsageData(pageQuery: UsagePageQuery) {
  const [filters, setFilters] = useState<UsageResult<UsageFilters> | null>(null)
  const [page, setPage] = useState<QueryResult<UsagePageQuery, UsagePageData> | null>(null)
  const [filterAttempt, setFilterAttempt] = useState(0)
  const [pageAttempt, setPageAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    getUsageFilters(controller.signal).then(data => {
      if (!controller.signal.aborted) setFilters({ data, error: null })
    }).catch(error => {
      if (!controller.signal.aborted) setFilters({ data: null, error: error instanceof Error ? error.message : '筛选项加载失败' })
    })
    return () => controller.abort()
  }, [filterAttempt])

  useEffect(() => {
    const controller = new AbortController()
    getUsageConsumptions(pageQuery, controller.signal).then(data => {
      if (!controller.signal.aborted) setPage({ query: pageQuery, result: { data, error: null } })
    }).catch(error => {
      if (!controller.signal.aborted) setPage({ query: pageQuery, result: { data: null, error: error instanceof Error ? error.message : '消耗明细加载失败' } })
    })
    return () => controller.abort()
  }, [pageQuery, pageAttempt])

  // 清除当前失败结果再重试，以立即恢复加载态并禁用重复操作。
  function retryFilters() { setFilters(null); setFilterAttempt(value => value + 1) }
  // 明细重试不重置筛选条件或页码，也不重复加载筛选项。
  function retryPage() { setPage(null); setPageAttempt(value => value + 1) }

  return {
    filters,
    page: page?.query === pageQuery ? page.result : null,
    retryFilters, retryPage,
  }
}
