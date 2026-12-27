// 在我的空间与画布浮层共用筛选、分页、素材卡片和单项／批量管理。
import React from 'react'
import { cn } from 'cn'
import { batchHideAssets, getAssetPage, type AssetPageItem, type AssetPageRequest } from '@/api/assets'
import { CANVAS_CONVERT_MAX_IDS } from '@/api/canvasResources'
import DeleteConfirmDialog from '@/page/components/DeleteConfirmDialog'
import { toast } from '@/components/toast'
import ArchiveMediaCard from './ArchiveMediaCard'
import ArchiveSelectionBar from './ArchiveSelectionBar'
import AssetKindFilter, { ARCHIVE_FILE_TYPES, type ArchiveMediaKind, type AssetKind } from './AssetKindFilter'
import ArchiveTimeFilter from './ArchiveTimeFilter'
import ArchiveSortFilter from './ArchiveSortFilter'
import { getArchiveDateRange, type ArchiveTimeRange } from './archiveTimeRange'
import ListPaginationFooter from '@/page/components/ListPaginationFooter'
import CatalogGridSkeleton from '@/page/components/CatalogGridSkeleton'
import './archiveGallery.less'

// 只映射已确认的媒体类型，未知值继续跳过，不回退为默认媒体。
const ARCHIVE_MEDIA_KINDS = new Map<string, ArchiveMediaKind>([
  [ARCHIVE_FILE_TYPES.image, 'image'],
  [ARCHIVE_FILE_TYPES.video, 'video'],
  [ARCHIVE_FILE_TYPES.audio, 'audio'],
])

type Props = { mode: 'page' | 'canvas'; onAddToCanvas?: (assetIds: string[]) => Promise<void>; onCreateCanvas?: (assetIds: string[]) => Promise<void> }

// 两种入口共用查询、勾选和删除；等待时按入口展示骨架，空间页沿用原响应式列数和请求时序。
export default function ArchiveGallery(props: Props) {
  const { mode } = props
  const [kindFilter, setKindFilter] = React.useState<AssetKind>('all')
  const [timeFilter, setTimeFilter] = React.useState<ArchiveTimeRange>('all')
  const [sortOrder, setSortOrder] = React.useState<'asc' | 'desc'>('desc')
  const [serverAssets, setServerAssets] = React.useState<AssetPageItem[]>([])
  const [loading, setLoading] = React.useState(true)
  const [loadingMore, setLoadingMore] = React.useState(false)
  const [loadMoreError, setLoadMoreError] = React.useState('')
  const [nextOffset, setNextOffset] = React.useState<string | null>(null)
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(() => new Set())
  const [singleDeleteId, setSingleDeleteId] = React.useState<string | null>(null)
  const [deleteOpen, setDeleteOpen] = React.useState(false)
  const [deleteBusy, setDeleteBusy] = React.useState(false)
  const [addBusy, setAddBusy] = React.useState(false)
  const [reload, setReload] = React.useState(0)
  const requestEpoch = React.useRef(0)
  const querySnapshot = React.useRef<AssetPageRequest>({})
  // 全部分类可能包含其他资产类型；只展示已确认的媒体，并按实际可见项判断空态。
  const mediaAssets = serverAssets.flatMap((asset, index) => {
    const kind = ARCHIVE_MEDIA_KINDS.get(asset.fileType ?? '')
    return kind ? [{ asset, kind, index }] : []
  })

  // 首屏组装并保存完整查询条件；微任务发起前检查版本，跳过 StrictMode 首轮作废的查询。
  React.useEffect(() => {
    const epoch = ++requestEpoch.current
    setSelectedIds(new Set())
    setSingleDeleteId(null)
    setDeleteOpen(false)
    setLoading(true)
    setLoadingMore(false)
    setLoadMoreError('')
    setServerAssets([])
    setNextOffset(null)
    const params: AssetPageRequest = {
      size: 18, sortOrder, ...getArchiveDateRange(timeFilter),
      ...(kindFilter === 'all' ? {} : { fileType: [ARCHIVE_FILE_TYPES[kindFilter]] }),
    }
    querySnapshot.current = params
    queueMicrotask(() => {
      if (epoch !== requestEpoch.current) return
      void getAssetPage(params).then(({ data }) => {
        if (epoch !== requestEpoch.current) return
        setServerAssets(data?.items ?? [])
        setNextOffset(data?.nextOffset || null)
      }).catch((err: unknown) => {
        if (epoch !== requestEpoch.current) return
        toast(err instanceof Error ? err.message : '创作档案加载失败', 'error')
      }).finally(() => {
        if (epoch === requestEpoch.current) setLoading(false)
      })
    })
    return () => { requestEpoch.current += 1 }
  }, [kindFilter, timeFilter, sortOrder, reload])

  // 按资产标识切换选择；提交期间冻结草稿以便失败后重试。
  const toggleSelected = (assetId: string) => {
    if (deleteBusy || addBusy) return
    setSelectedIds((current) => {
      const next = new Set(current)
      if (next.has(assetId)) next.delete(assetId)
      else next.add(assetId)
      return next
    })
  }

  // 单项与批量确认共用提交；失败保留目标供重试，成功只重新查询当前条件。
  const confirmDelete = async () => {
    const assetIds = singleDeleteId ? [singleDeleteId] : [...selectedIds]
    if (deleteBusy || assetIds.length === 0) return
    setDeleteBusy(true)
    try {
      await batchHideAssets(assetIds)
      setDeleteOpen(false)
      setSingleDeleteId(null)
      setReload((current) => current + 1)
      toast('创作档案已删除', 'success')
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : '创作档案删除失败', 'error')
    } finally {
      setDeleteBusy(false)
    }
  }

  // 转换操作独立检查单次上限；超限仍保留勾选供删除等其他操作使用。
  const addSelectedToCanvas = async () => {
    const action = props.mode === 'page' ? props.onCreateCanvas : props.onAddToCanvas
    if (!action || addBusy || deleteBusy || selectedIds.size === 0 || selectedIds.size > CANVAS_CONVERT_MAX_IDS) return
    setAddBusy(true)
    try {
      await action([...selectedIds])
      setSelectedIds(new Set())
      if (props.mode === 'canvas') toast('已添加到画布', 'success')
    } catch (error) {
      toast(error instanceof Error ? error.message : '添加到画布失败', 'error')
    } finally {
      setAddBusy(false)
    }
  }

  // 后续页复用完整查询快照，仅追加原样游标；失败可重试，条件改变后不追加旧结果。
  const loadMore = async () => {
    if (!nextOffset || loadingMore) return
    const epoch = requestEpoch.current
    setLoadingMore(true)
    setLoadMoreError('')
    try {
      const { data } = await getAssetPage({ ...querySnapshot.current, offset: nextOffset })
      if (epoch !== requestEpoch.current) return
      setServerAssets((current) => [...current, ...(data?.items ?? [])])
      setNextOffset(data?.nextOffset || null)
    } catch (err: unknown) {
      if (epoch === requestEpoch.current) setLoadMoreError(err instanceof Error ? err.message : '更多创作档案加载失败')
    } finally {
      if (epoch === requestEpoch.current) setLoadingMore(false)
    }
  }

  // 空间页筛选栏已有 24px 下边距，与 Entity 库一致，外层不再叠加行间距。
  return <div className={cn('archive-gallery flex min-h-0 flex-col', mode === 'canvas' && '@container relative flex-1 gap-0 overflow-hidden', mode === 'page' && selectedIds.size > 0 && 'pb-[calc(6rem+env(safe-area-inset-bottom))]')}>
    <div className={cn('asset-center-panel-kind-filter flex gap-2', mode === 'canvas' ? 'grid grid-cols-1 items-center gap-3 px-4 pt-3 pb-2 @min-[440px]:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]' : 'flex-wrap items-center justify-between')}>
      <AssetKindFilter value={kindFilter} onChange={setKindFilter} browseOnly={mode === 'page'} />
      {/* 同行时让两个按钮直接参与外层 2:1:1 网格；窄屏仍由此容器承载第二行。 */}
      <div className={cn(mode === 'canvas' ? 'grid w-full min-w-0 grid-cols-2 gap-3 @min-[440px]:contents [&>button]:w-full [&>button]:min-w-0' : 'ml-auto flex max-w-full flex-wrap items-center justify-end gap-2')}>
        <ArchiveSortFilter value={sortOrder} onChange={setSortOrder} />
        <ArchiveTimeFilter value={timeFilter} onChange={setTimeFilter} />
      </div>
    </div>
    {/* 画布浮层的 12px 间距拆为筛选栏底部 8px 和滚动区顶部 4px，选中描边不会被裁切。 */}
    <div className={cn('asset-center-panel-grid-container', mode === 'canvas' && 'px-4 pt-1 pb-4')}>
      {loading && <CatalogGridSkeleton kind="archive" surface={mode} count={mode === 'canvas' ? 9 : 18} />}
      {!loading && mediaAssets.length === 0 && (mode === 'canvas'
        ? <p className="py-12 text-center text-muted-foreground">暂无创作档案</p>
        : <div className="flex items-center justify-center py-5"><span className="text-xs text-muted-foreground">暂无创作档案</span></div>)}
      {!loading && <div className={cn('asset-center-panel-grid grid', mode === 'page' ? 'grid-cols-2 gap-x-5 gap-y-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6' : 'grid-cols-3 gap-3')}>
        {mediaAssets.map(({ asset, kind, index }) => <ArchiveMediaCard key={asset.assetId || asset.mediaDetail.filePath + '-' + index} asset={asset} kind={kind} mode={mode}
          selected={Boolean(asset.assetId && selectedIds.has(asset.assetId))}
          onToggleSelect={asset.assetId ? () => toggleSelected(asset.assetId!) : undefined}
          onDelete={asset.assetId ? () => { setSingleDeleteId(asset.assetId!); setDeleteOpen(true) } : undefined} deleteBusy={deleteBusy} />)}
      </div>}
      {!loading && loadingMore && <CatalogGridSkeleton kind="archive" surface={mode} count={mode === 'canvas' ? 3 : 6} className={mode === 'canvas' ? 'mt-3' : 'mt-4'} />}
      {!loading && !loadingMore && <ListPaginationFooter hasMore={Boolean(nextOffset)} hasItems={mediaAssets.length > 0}
        loadingMore={loadingMore} error={loadMoreError} onLoadMore={() => void loadMore()} />}
    </div>
    {/* 空间底栏背景保持 1344px 上限，操作内容复用列表的 1200px 上限与页面留白，单行高度保持 56px。 */}
    {selectedIds.size > 0 && <div className={cn('flex justify-center', mode === 'page'
      ? 'archive-page-batch-position pointer-events-none fixed bottom-0 right-0 left-[var(--workspace-sidebar-width,0px)] z-20 px-6 lg:px-10'
      : 'min-h-[57px] w-full shrink-0 items-center rounded-b-lg border-t bg-popover px-4 py-3')}>
      <ArchiveSelectionBar className={mode === 'page'
        ? 'relative w-full max-w-[1200px] min-h-14 justify-between gap-2 rounded-none border-0 bg-transparent px-0 pt-[9px] pb-[calc(9px+env(safe-area-inset-bottom))] shadow-none'
        : 'w-full justify-between gap-2 rounded-none border-0 bg-transparent p-0 shadow-none'}
        previews={[...selectedIds].slice(0, 4).flatMap(id => { const item = mediaAssets.find(item => item.asset.assetId === id); return item ? [item] : [] })}
        count={selectedIds.size} busy={deleteBusy || addBusy} adding={addBusy}
        canAdd={Boolean(mode === 'page' ? props.onCreateCanvas : props.onAddToCanvas)}
        onClear={() => setSelectedIds(new Set())}
        onDelete={mode === 'page' ? () => { setSingleDeleteId(null); setDeleteOpen(true) } : undefined}
        onAdd={() => void addSelectedToCanvas()} />
    </div>}
    <DeleteConfirmDialog open={deleteOpen} busy={deleteBusy} title="删除创作档案"
      onClose={() => { setDeleteOpen(false); setSingleDeleteId(null) }} onConfirm={confirmDelete}>
      {singleDeleteId ? '确定从创作档案中移除这 1 项吗？' : `确定从创作档案中移除已选择的 ${selectedIds.size} 项吗？`}
    </DeleteConfirmDialog>
  </div>
}
