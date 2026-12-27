// 用量统计页面：协调筛选、分页和下载，并按登录身份隔离页面状态。
import { useMemo, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useAuth } from '@/stores/authStore'
import UsageDateFilter from './UsageDateFilter'
import UsageFilters from './UsageFilters'
import UsageDownloadButton from './UsageDownloadButton'
import UsageTable from './UsageTable'
import { getUsageDatePreset, getUsageTimeQuery } from './usageDateRange'
import { useUsageData } from './useUsageData'

// 身份变化时卸载旧查询与下载，普通 Token 刷新不重置页面条件。
export default function UsagePage() {
  const identity = useAuth(state => JSON.stringify([state.user?.tenant_id, state.user?.id, state.sessionVersion]))
  return <UsageContent key={identity} />
}

// 默认近 30 天和不限模型；日期变化保留模型数组，任务变化清空模型，各筛选变化均回首页。
function UsageContent() {
  const [selection, setSelection] = useState(() => ({ dateRange: getUsageDatePreset('month'), task: '', models: [] as string[], page: 1 }))
  const timeQuery = useMemo(() => getUsageTimeQuery(selection.dateRange), [selection.dateRange])
  const query = useMemo(() => ({
    ...timeQuery,
    ...(selection.task === '' ? {} : { source_biz_type: selection.task }),
    ...(selection.models.length === 0 ? {} : { model_code: selection.models }),
  }), [timeQuery, selection.task, selection.models])
  const pageQuery = useMemo(() => ({ ...query, page_no: selection.page, page_size: 10 }), [query, selection.page])
  const { filters, page, retryFilters, retryPage } = useUsageData(pageQuery)

  return <section aria-labelledby="usage-title" className="mx-auto max-w-[1200px] space-y-6 pt-9 pb-6 max-[600px]:pt-6">
    <header>
      <h1 id="usage-title" className="text-2xl font-semibold">用量统计</h1>
      <p className="mt-1.5 text-sm text-muted-foreground">查看图片、视频和音频生成的积分消耗。</p>
    </header>
    <Card>
      <CardHeader><CardTitle><h2>消耗明细</h2></CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="用量筛选">
          <UsageDateFilter value={selection.dateRange} onApply={dateRange => setSelection(current => ({ ...current, dateRange, page: 1 }))} />
          <UsageFilters result={filters} task={selection.task} modelCodes={selection.models} onRetry={retryFilters}
            onTaskChange={task => setSelection(current => ({ ...current, task, models: [], page: 1 }))}
            onModelChange={models => setSelection(current => ({ ...current, models, page: 1 }))} />
          <UsageDownloadButton query={query} disabled={!page?.data || page.data.total === 0} total={page?.data ? page.data.total : null} />
        </div>
        <UsageTable result={page} onRetry={retryPage} onPageChange={next => setSelection(current => ({ ...current, page: next }))} />
      </CardContent>
    </Card>
  </section>
}
