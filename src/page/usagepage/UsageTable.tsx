// 使用官方表格与分页展示消耗明细，明确区分加载、失败和合法空结果。
import type { UsagePageData } from '@/api/usage'
import { IconListDetails, IconMusic, IconPhoto, IconVideo } from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import { Pagination, PaginationContent, PaginationItem, PaginationPrevious, PaginationNext } from '@/components/ui/pagination'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { UsageResult } from './useUsageData'

// 按浏览器时区展示到分钟，保留时间字符串携带的偏移，不为后端补时区。
function formatUsageTime(value: string) {
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(new Date(value))
}

// 按任务编码选择装饰图标，其他任务使用通用任务图标；名称继续直接展示后端标签。
function UsageTaskType({ type, label }: { type: string | null; label: string | null }) {
  const Icon = type === 'image_generation' ? IconPhoto
    : type === 'video_generation' ? IconVideo
      : type === 'audio_generation' ? IconMusic : IconListDetails
  return <span className="inline-flex items-center gap-2">
    <Icon aria-hidden className="size-4 shrink-0 text-primary" />
    <span>{label === null ? '—' : label}</span>
  </span>
}

// 服务端决定行顺序、标签、积分和总页数；提示行保持透明背景，数据行保留 hover，换页只通知父级。
export default function UsageTable({ result, onRetry, onPageChange }: {
  result: UsageResult<UsagePageData> | null
  onRetry: () => void
  onPageChange: (page: number) => void
}) {
  const data = result?.data
  const previousDisabled = !data || data.page_no <= 1 || data.total_pages === 0
  const nextDisabled = !data || data.page_no >= data.total_pages
  return <div className="space-y-3" aria-busy={result === null}>
    <div className="overflow-hidden rounded-lg border">
      <Table aria-label="消耗明细" className="min-w-[700px]">
        <TableHeader>
          <TableRow>
            <TableHead className="w-[20%] pl-3">消耗时间</TableHead>
            <TableHead className="w-[15%]">任务类型</TableHead>
            <TableHead className="w-[38%]">模型</TableHead>
            <TableHead className="w-[19%]">项目名称</TableHead>
            <TableHead className="pr-3 text-right">消耗积分</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data && data.items.map(item => <TableRow key={item.id}>
            <TableCell className="pl-3"><time dateTime={item.occurred_at}>{formatUsageTime(item.occurred_at)}</time></TableCell>
            <TableCell><UsageTaskType type={item.source_biz_type} label={item.source_biz_type_label} /></TableCell>
            <TableCell className="whitespace-normal break-words">{item.model_name === null ? '—' : item.model_name}</TableCell>
            <TableCell className="whitespace-normal break-words">{item.project_name === null ? '—' : item.project_name}</TableCell>
            <TableCell className="pr-3 text-right font-semibold tabular-nums">{item.points}</TableCell>
          </TableRow>)}
          {(!data || data.items.length === 0) && <TableRow className="hover:bg-transparent">
            <TableCell colSpan={5} className="h-80 px-4 text-left sm:text-center">
              <div role={result?.error ? 'alert' : 'status'} className="space-y-2">
                <p className="font-medium">{result === null ? '消耗明细加载中…' : result.error ? '消耗明细加载失败' : '暂无消耗记录'}</p>
                {result?.error && <><p className="text-sm text-destructive">{result.error}</p><Button variant="outline" onClick={onRetry}>重试明细</Button></>}
              </div>
            </TableCell>
          </TableRow>}
        </TableBody>
      </Table>
    </div>
    <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
      <span aria-live="polite">{data ? `共 ${data.total} 条记录` : '记录数 —'}</span>
      <Pagination aria-label="消耗明细分页" className="mx-0 w-auto">
        <PaginationContent>
          {/* 禁用链接同时移出 Tab 顺序并阻止点击；启用时拦截导航，保持页面条件。 */}
          <PaginationItem><PaginationPrevious href={previousDisabled ? undefined : '#'} aria-disabled={previousDisabled} tabIndex={previousDisabled ? -1 : 0}
            className={previousDisabled ? 'pointer-events-none' : undefined}
            onClick={event => { event.preventDefault(); if (!previousDisabled && data) onPageChange(data.page_no - 1) }} /></PaginationItem>
          <PaginationItem><span className="px-2 tabular-nums" aria-live="polite">
            {data ? (data.total_pages === 0 ? '0 / 0' : `${data.page_no} / ${data.total_pages}`) : '— / —'}
          </span></PaginationItem>
          <PaginationItem><PaginationNext href={nextDisabled ? undefined : '#'} aria-disabled={nextDisabled} tabIndex={nextDisabled ? -1 : 0}
            className={nextDisabled ? 'pointer-events-none' : undefined}
            onClick={event => { event.preventDefault(); if (!nextDisabled && data) onPageChange(data.page_no + 1) }} /></PaginationItem>
        </PaginationContent>
      </Pagination>
    </div>
  </div>
}
