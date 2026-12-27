// 统一列表首屏加载、加载更多、失败重试和末页提示，不参与各列表的请求与游标管理。
import { IconLoader2 } from '@tabler/icons-react'
import { Button } from '@/components/AppButton'

type Props = {
  hasMore: boolean
  hasItems: boolean
  loadingMore: boolean
  error?: string
  onLoadMore: () => void
}

// 以相同图标和文案播报列表数据正在加载。
export function ListLoadingStatus() {
  return <div role="status" className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
    <IconLoader2 size={18} className="animate-spin" aria-hidden />
    <span>数据加载中...</span>
  </div>
}

// 根据列表运行态展示加载图标与文字、重试或末页提示，空列表由所属页面展示空态。
export default function ListPaginationFooter({ hasMore, hasItems, loadingMore, error, onLoadMore }: Props) {
  if (!hasMore && !hasItems) return null
  return <div className="flex flex-col items-center gap-2 pt-8 text-center">
    {error && hasMore && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {hasMore
      ? <Button type="button" variant="outline" loading={loadingMore} onClick={onLoadMore}>
        {loadingMore ? '数据加载中...' : error ? '重试' : '加载更多'}
      </Button>
      : <p className="text-sm text-muted-foreground">没有更多数据</p>}
  </div>
}
