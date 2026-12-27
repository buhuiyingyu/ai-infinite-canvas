// 获取 Skill 分类与分页结果，切换条件取消旧请求，失败保留当前页以便重试。
import React from 'react'
import { listSkillCategories, listSkills, type SkillCategory, type SkillItem, type SkillListRequest } from '@/api/skills'
import { buildSkillListRequest } from './skillSelection'

// 分类与列表共享查询条件；浏览入口优先推荐，面板可指定无推荐时选首项，其他入口继续查询全部。
export function useSkillCatalog({ mode, canvas, source, query = '', browse = false, categoryFallback = 'all' }: Pick<SkillListRequest, 'mode' | 'canvas' | 'source' | 'query'> & { browse?: boolean; categoryFallback?: 'all' | 'first' }) {
  const [categories, setCategories] = React.useState<SkillCategory[]>([])
  const [categoryId, setCategoryId] = React.useState('')
  const [tagsMode, setTagsMode] = React.useState<string | null>(null)
  const [tagsError, setTagsError] = React.useState(false)
  const [revision, setRevision] = React.useState(0)
  const [debouncedQuery, setDebouncedQuery] = React.useState(query.trim())
  const [page, setPage] = React.useState<{ key: string; items: SkillItem[]; cursor: string | null; hasMore: boolean }>({ key: '', items: [], cursor: null, hasMore: false })
  const [loading, setLoading] = React.useState(false)
  const [error, setError] = React.useState(false)
  const requestRef = React.useRef<AbortController | null>(null)
  const modeKey = JSON.stringify([mode ?? null, canvas ?? null])

  React.useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query.trim()), 200)
    return () => clearTimeout(timer)
  }, [query])

  React.useEffect(() => {
    // 分类就绪后才查列表；保留有效选择，面板首项策略只消费接口条目，不补造“全部”等分类。
    const controller = new AbortController()
    setTagsError(false)
    setTagsMode(null)
    listSkillCategories({ mode, ...(canvas !== undefined ? { canvas } : {}) }, controller.signal).then(data => {
      if (controller.signal.aborted) return
      setCategories(data.categories)
      // “全部”由缺省 categoryId 表示；推荐只使用服务端明确返回的入口。
      setCategoryId(current => data.categories.some(item => item.value === current) ? current
        : browse ? data.categories.find(item => item.kind === 'recommended')?.value ?? (categoryFallback === 'first' ? data.categories[0]?.value ?? '' : '') : '')
      setTagsMode(modeKey)
    }).catch(() => { if (!controller.signal.aborted) setTagsError(true) })
    return () => controller.abort()
  }, [mode, canvas, modeKey, browse, categoryFallback, revision])

  const ready = tagsMode === modeKey && !tagsError
  const request = buildSkillListRequest({ mode, canvas, source, query: debouncedQuery, categoryId: browse ? categoryId : undefined })
  const key = JSON.stringify(request)

  // 翻页只接受当前条件且持续推进的游标；新查询和卸载会取消请求及丢弃迟到响应。
  const fetchPage = React.useCallback(async (cursor?: string) => {
    requestRef.current?.abort()
    const controller = new AbortController()
    requestRef.current = controller
    setLoading(true)
    setError(false)
    try {
      // key 是本次查询的序列化快照，续页不能读取期间变化的界面参数。
      const result = await listSkills({ ...JSON.parse(key), ...(cursor ? { cursor } : {}) }, controller.signal)
      if (controller.signal.aborted) return
      // 游标未推进时丢弃异常页，保留已加载内容和重试游标，阻止连续触底重复请求。
      if (cursor && result.nextCursor === cursor) {
        setError(true)
        setPage(previous => ({ ...previous, hasMore: false }))
        return
      }
      setPage(previous => {
        const items = cursor && previous.key === key ? [...previous.items, ...result.items] : result.items
        return { key, items: items.filter((item, index) => items.findIndex(other => other.id === item.id) === index), cursor: result.nextCursor, hasMore: result.hasMore }
      })
    } catch {
      if (!controller.signal.aborted) setError(true)
    } finally {
      if (requestRef.current === controller) requestRef.current = null
      if (!controller.signal.aborted) setLoading(false)
    }
  }, [key])

  React.useEffect(() => {
    setPage({ key: '', items: [], cursor: null, hasMore: false })
    setError(false)
    if (ready) void fetchPage()
    return () => requestRef.current?.abort()
  }, [fetchPage, ready, revision])

  const current = ready && query.trim() === debouncedQuery && page.key === key
  return {
    categories: tagsMode === modeKey ? categories : [], categoryId, setCategoryId,
    items: current ? page.items : [],
    loading: !tagsError && (!ready || loading || query.trim() !== debouncedQuery),
    error: tagsError || error,
    hasMore: current && page.hasMore,
    // 分类错误需要重取分类；分页错误重试同一游标，不重复追加首屏。
    retry: () => tagsError ? setRevision(value => value + 1) : void fetchPage(current && page.cursor ? page.cursor : undefined),
    // 滚动事件可能在状态提交前连续触发，用请求引用同步阻止同一游标被重复加载。
    loadMore: () => { if (!loading && !requestRef.current && current && page.hasMore && page.cursor) void fetchPage(page.cursor) },
  }
}
