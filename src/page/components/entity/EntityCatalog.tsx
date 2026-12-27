// 共用无会话主体列表及个人管理；空间页可将所选主体加入新项目画布。
import React from 'react'
import { IconMessagePlus, IconSearch, IconX } from '@tabler/icons-react'
import type { EntityPageItem, EntityPageResponse, EntityScope, EntityType } from '@/api/entity'
import { getEntityPage } from '@/api/entity'
import { CANVAS_CONVERT_MAX_IDS } from '@/api/canvasResources'
import { deleteEntity } from './entityService'
import { Button } from '@/components/AppButton'
import { ActionBar } from '@/components/ui/action-bar'
import { ChoiceGroup } from '@/components/ChoiceGroup'
import { Input } from '@/components/ui/input'
import DeleteConfirmDialog from '@/page/components/DeleteConfirmDialog'
import { toast } from '@/components/toast'
import { EntityCard, EntityCreateCard } from './EntityCards'
import { useEntityEditor } from './EntityEditorProvider'
import ListPaginationFooter from '@/page/components/ListPaginationFooter'
import CatalogGridSkeleton from '@/page/components/CatalogGridSkeleton'
import CanvasConvertButton from '@/page/components/CanvasConvertButton'

const TYPE_OPTIONS = [
  { label: '角色', value: 'character' }, { label: '产品与道具', value: 'prop' },
  { label: '场景', value: 'scene' },
]
const PAGE_SIZE = 20
const MAX_PAGE_SIZE = 100

// 翻页与管理后重查均沿用最后一页的游标；接口允许空页省略 items。
function appendPage(current: EntityPageResponse, next: EntityPageResponse): EntityPageResponse {
  return { ...next, items: [...(current.items ?? []), ...(next.items ?? [])] }
}

type Props = {
  mode: 'canvas'; open: boolean; onClose: () => void
  confirmBusy?: boolean
  onConfirm?: (items: EntityPageItem[]) => void | Promise<void>
  onAddToCanvas?: (items: EntityPageItem[]) => Promise<void>
  addLabel?: '添加并连接'
  onDeleted?: (id: string) => void
} | { mode: 'browse'; hideSelection?: boolean; onCreateCanvas?: (items: EntityPageItem[]) => Promise<void> }

// 管理主体列表、筛选、选择和删除；两处入口均按主体类型展示加载骨架，同条件刷新保留原列表及滚动位置。
export default function EntityCatalog(props: Props) {
  const browse = props.mode === 'browse'
  // 仅控制当前入口的选择展示，保留状态、回调和批量提交实现，便于恢复。
  const hideSelection = browse && props.hideSelection === true
  const open = browse ? true : props.open
  const { openCreate, openEdit, openRename, deleting, setDeleting, revision } = useEntityEditor()
  const [canvasScope, setCanvasScope] = React.useState<EntityScope>('personal')
  const scope = browse ? 'personal' : canvasScope
  const [type, setType] = React.useState<EntityType>('character')
  const [searchText, setSearchText] = React.useState('')
  const searchInputRef = React.useRef<HTMLInputElement>(null)
  const [listElement, setListElement] = React.useState<HTMLDivElement | null>(null)
  const [query, setQuery] = React.useState('')
  const [page, setPage] = React.useState<EntityPageResponse | null>(null)
  const [loading, setLoading] = React.useState(open)
  const [loadingMore, setLoadingMore] = React.useState(false)
  const [loadMoreError, setLoadMoreError] = React.useState('')
  const [reload, setReload] = React.useState(0)
  const [deleteBusy, setDeleteBusy] = React.useState(false)
  const [addBusy, setAddBusy] = React.useState(false)
  const [sendingId, setSendingId] = React.useState<string | null>(null)
  const addPending = React.useRef(false)
  const [draftItems, setDraftItems] = React.useState<EntityPageItem[]>([])
  const requestEpoch = React.useRef(0)

  // 单张只提交当前主体且保留其他选择；与批量共用互斥、上限校验及错误反馈。
  const addSelectedToCanvas = async (item?: EntityPageItem) => {
    const action = props.mode === 'browse' ? props.onCreateCanvas : props.onAddToCanvas
    const items = item ? [item] : draftItems
    if (!action || addPending.current || !items.length || items.length > CANVAS_CONVERT_MAX_IDS) return
    addPending.current = true
    setAddBusy(true)
    setSendingId(item?.entity_id ?? null)
    try {
      await action(items)
      setDraftItems((current) => current.filter((selected) => !items.some((sent) => sent.entity_id === selected.entity_id)))
      if (props.mode === 'canvas') toast(props.addLabel === '添加并连接' ? 'Entity 已添加并连接' : 'Entity 已添加到画布', 'success')
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Entity 添加到画布失败', 'error')
    } finally {
      addPending.current = false
      setAddBusy(false)
      setSendingId(null)
    }
  }

  // 输入即时显示；停输 500 毫秒后才查询，继续输入或卸载时取消待执行的搜索。
  React.useEffect(() => {
    const timer = window.setTimeout(() => setQuery(searchText.trim()), 500)
    return () => window.clearTimeout(timer)
  }, [searchText])

  // 首屏和手动翻页固定 20 条；画布管理后按已加载范围刷新，不复用变更前的游标。
  const queryPage = React.useCallback((cursor?: string, signal?: AbortSignal, size = PAGE_SIZE) => {
    return getEntityPage({
      scope, entity_type: type, query, ...(cursor ? { cursor } : {}), size,
    }, signal)
  }, [scope, type, query])

  const previousQuery = React.useRef<typeof queryPage | null>(null)
  // 只在发起重查时读取当前条数，避免手动翻页改变列表长度又触发首屏查询。
  const getLoadedCount = React.useEffectEvent(() => page?.items?.length ?? 0)

  React.useEffect(() => {
    if (!open) return
    const epoch = ++requestEpoch.current
    const controller = new AbortController()
    const loaded = !browse && previousQuery.current === queryPage ? getLoadedCount() : 0
    previousQuery.current = queryPage
    setLoading(true)
    setLoadingMore(false)
    setLoadMoreError('')
    // 同条件重查期间保留网格高度和滚动位置；切换筛选时清空旧结果。
    if (!loaded) setPage(null)

    // 按完整页补齐删除留下的空位，超过单次上限时按新游标分批读取，最后一次替换。
    const readPages = async () => {
      const count = Math.max(1, Math.ceil(loaded / PAGE_SIZE)) * PAGE_SIZE
      const size = Math.min(count, MAX_PAGE_SIZE)
      let { data } = await queryPage(undefined, controller.signal, size)
      for (let remaining = count - size; remaining > 0 && data?.has_more && data.next_cursor; remaining -= MAX_PAGE_SIZE) {
        if (epoch !== requestEpoch.current) return
        const next = await queryPage(data.next_cursor, controller.signal, Math.min(remaining, MAX_PAGE_SIZE))
        if (!next.data) throw new Error('主体列表响应无效')
        data = appendPage(data, next.data)
      }
      if (epoch === requestEpoch.current) setPage(data)
    }
    void readPages().catch((cause) => {
      if (!controller.signal.aborted && epoch === requestEpoch.current) {
        toast(cause instanceof Error ? cause.message : '主体列表加载失败', 'error')
      }
    }).finally(() => {
      if (epoch === requestEpoch.current) setLoading(false)
    })
    return () => { controller.abort(); requestEpoch.current += 1 }
  }, [open, revision, reload, queryPage, browse])

  // 直接拼接接口返回的下一页主体，忽略筛选切换前的响应；失败保留游标供重试。
  const loadMore = async () => {
    if (!page?.has_more || !page.next_cursor || loading || loadingMore) return
    const epoch = requestEpoch.current
    setLoadingMore(true)
    setLoadMoreError('')
    try {
      const { data } = await queryPage(page.next_cursor)
      if (epoch !== requestEpoch.current) return
      if (!data) throw new Error('主体列表响应无效')
      setPage((current) => current && current.next_cursor === page.next_cursor
        ? appendPage(current, data) : current)
    } catch (cause) {
      if (epoch === requestEpoch.current) setLoadMoreError(cause instanceof Error ? cause.message : '更多主体加载失败')
    } finally {
      if (epoch === requestEpoch.current) setLoadingMore(false)
    }
  }

  // 删除个人主体后刷新当前列表，失败时保留确认弹窗并 toast 提示。
  const confirmDelete = async () => {
    if (!deleting || deleteBusy) return
    setDeleteBusy(true)
    try {
      await deleteEntity(deleting.entity_id)
      // 删除是即时管理操作，取消选择也不能恢复已删除主体。
      setDraftItems((current) => current.filter((item) => item.entity_id !== deleting.entity_id))
      if (props.mode === 'canvas') {
        // 删除已成功，即使随后刷新失败也不能让已删除的卡片重新参与操作。
        setPage(current => current && { ...current, items: current.items?.filter(item => item.entity_id !== deleting.entity_id) })
        props.onDeleted?.(deleting.entity_id)
      }
      setDeleting(null)
      setReload((current) => current + 1)
      toast('主体已删除', 'success')
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : '主体删除失败', 'error')
    } finally {
      setDeleteBusy(false)
    }
  }

  // 按主体 ID 切换选择；搜索、分类、资产范围与翻页均保留已选项。
  const toggleSelection = (item: EntityPageItem) => {
    if (addBusy) return
    setDraftItems((current) => current.some((value) => value.entity_id === item.entity_id)
      ? current.filter((value) => value.entity_id !== item.entity_id) : [...current, item])
  }

  // 顶部画布入口使用整行浅灰搜索框；空间页继续保留聚焦边框与清空后的焦点回交。
  const searchField = <div className={browse ? 'group/search relative w-full min-w-0 sm:ml-auto sm:w-60' : 'relative min-w-0 in-[.canvas-entity-menu]:order-first'}>
    <IconSearch size={browse ? 14 : 16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground in-[.canvas-entity-menu]:left-[11px] in-[.canvas-entity-menu]:size-[13px] in-[.canvas-entity-menu]:text-[#c6c6d0]" />
    <Input ref={searchInputRef} autoComplete={browse ? 'off' : undefined} value={searchText} onChange={(event) => setSearchText(event.currentTarget.value)} placeholder={browse ? "搜索名称" : "搜索主体"} aria-label="搜索主体" className={browse ? 'h-9 w-full rounded-[10px] border-transparent bg-[#f7f8fa] pl-[34px] pr-9 text-[13px] group-focus-within/search:border-[#b7a0ff] group-focus-within/search:bg-background focus-visible:border-[#b7a0ff] focus-visible:ring-0 md:text-[13px]' : 'w-full pl-9 in-[.canvas-entity-menu]:h-[30px] in-[.canvas-entity-menu]:rounded-[9px] in-[.canvas-entity-menu]:border-0 in-[.canvas-entity-menu]:bg-[#f8f8fa] in-[.canvas-entity-menu]:pl-8 in-[.canvas-entity-menu]:pr-[11px] in-[.canvas-entity-menu]:text-[12.5px] md:in-[.canvas-entity-menu]:text-[12.5px] in-[.canvas-entity-menu]:font-normal in-[.canvas-entity-menu]:text-[#333333] in-[.canvas-entity-menu]:placeholder:text-[#757575] in-[.canvas-entity-menu]:focus-visible:ring-0'} />
    {browse && searchText && <button type="button" aria-label="清空搜索" className="pointer-events-none absolute right-1.5 top-1/2 flex size-6 -translate-y-1/2 items-center justify-center rounded text-[#547db5] opacity-0 group-hover/search:pointer-events-auto group-hover/search:opacity-100 group-focus-within/search:pointer-events-auto group-focus-within/search:opacity-100 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring" onClick={() => { setSearchText(''); searchInputRef.current?.focus() }}>
      <IconX size={14} stroke={2.5} aria-hidden />
    </button>}
  </div>
  // 顶部分类行没有内边距，取消按下时的 1px 下移，避免横向滚动容器产生纵向溢出。
  const typeFilter = <ChoiceGroup className={browse ? 'w-fit max-w-full shrink-0' : 'flex w-full min-w-0 flex-nowrap gap-0.5 overflow-x-auto p-0.5 [&>button]:grow [&>button]:shrink-0 [&>button]:whitespace-nowrap [&>button]:px-1 [&>button]:text-xs in-[.canvas-entity-menu]:gap-2 in-[.canvas-entity-menu]:bg-transparent in-[.canvas-entity-menu]:p-0 in-[.canvas-entity-menu]:[&>button]:grow-0 in-[.canvas-entity-menu]:[&>button]:active:translate-y-0! in-[.canvas-entity-menu]:[&>button]:rounded-full in-[.canvas-entity-menu]:[&>button]:bg-[#f2f2f6] in-[.canvas-entity-menu]:[&>button]:px-3 in-[.canvas-entity-menu]:[&>button]:text-[#6b6b7b] in-[.canvas-entity-menu]:[&>button[data-pressed]]:border-[#d9d2ff] in-[.canvas-entity-menu]:[&>button[data-pressed]]:bg-[#ece9ff] in-[.canvas-entity-menu]:[&>button[data-pressed]]:text-[#6d5cf0]'} options={TYPE_OPTIONS} value={type} onValueChange={(value) => setType(value as EntityType)} />

  return <div className={`flex w-full flex-col ${browse ? !hideSelection && draftItems.length > 0 ? 'pb-20' : '' : 'relative canvas-top-panel-safe-height h-[min(82dvh,740px)] overflow-hidden'}`} aria-label="Entity 主体">
    {!browse && <div className="flex items-center justify-between gap-2 border-b px-4 py-3 in-[.canvas-entity-menu]:border-b-0 in-[.canvas-entity-menu]:pb-0">
      <h2 className="font-medium">Entity 主体</h2>
      <Button variant="ghost" size="icon-sm" aria-label="关闭主体列表" onClick={props.onClose}><IconX aria-hidden /></Button>
    </div>}
    <div className={browse ? 'entity-filters flex w-full flex-wrap items-center gap-3 pb-6' : 'grid gap-3 border-b px-4 py-3 in-[.canvas-entity-menu]:border-b-0 in-[.canvas-entity-menu]:pb-2'}>
      {!browse && <ChoiceGroup className="w-full [&>button]:flex-1 in-[.canvas-entity-menu]:gap-0 in-[.canvas-entity-menu]:rounded-[10px] in-[.canvas-entity-menu]:bg-[#f1f1f5] in-[.canvas-entity-menu]:p-[3px] in-[.canvas-entity-menu]:[&>button]:rounded-[8px] in-[.canvas-entity-menu]:[&>button]:border-0 in-[.canvas-entity-menu]:[&>button]:bg-transparent in-[.canvas-entity-menu]:[&>button]:text-[12.5px] in-[.canvas-entity-menu]:[&>button]:text-[#8a8a99] in-[.canvas-entity-menu]:[&>button[data-pressed]]:bg-white in-[.canvas-entity-menu]:[&>button[data-pressed]]:text-[#17172a] in-[.canvas-entity-menu]:[&>button[data-pressed]]:shadow-[0_1px_3px_rgba(20,20,50,0.1)]" options={[{ value: 'personal', label: '我的资产' }, { value: 'system', label: '公共资产' }]} value={scope} onValueChange={(value) => setCanvasScope(value as EntityScope)} />}
      {browse ? <>{typeFilter}{searchField}</> : <div className="grid min-w-0 grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-center gap-3 in-[.canvas-entity-menu]:grid-cols-1">{typeFilter}{searchField}</div>}
    </div>
    {/* 顶部入口将原 12px 留白分为固定栏 8px 和列表内 4px，首行位置不变，描边与悬停上移不被裁切。 */}
    <div ref={browse ? undefined : setListElement} aria-busy={loading} className={browse ? 'min-h-0 flex-1' : '@container min-h-0 flex-1 overflow-y-auto px-4 py-4 in-[.canvas-entity-menu]:pt-1'}>
      {loading && !page && <CatalogGridSkeleton kind={type === 'character' ? 'character' : 'landscape'}
        surface={browse ? 'page' : 'canvas'} count={browse ? type === 'character' ? 12 : 8 : 6} />}
      {!loading && page && scope === 'system' && !page.items?.length && <div className="grid justify-items-center gap-3 py-12 text-center text-muted-foreground"><p>暂无主体</p></div>}
      {(!loading || page) && (scope === 'personal' || Boolean(page?.items?.length)) && <div inert={loading} className={browse ? `entity-grid grid w-full ${type === 'character' ? 'entity-grid-character' : 'entity-grid-landscape'}` : `grid gap-3 grid-cols-2 ${type === 'character' ? '@min-[384px]:grid-cols-3' : ''}`}>
        {scope === 'personal' && <EntityCreateCard type={type} mode={props.mode} onCreate={() => openCreate(type)} />}
        {page?.items?.map((item) => <EntityCard key={item.entity_id} item={item} mode={props.mode}
          menuBoundary={listElement ?? undefined}
          hideSelection={hideSelection} selected={draftItems.some((value) => value.entity_id === item.entity_id)} onToggle={() => toggleSelection(item)}
          onSend={() => void addSelectedToCanvas(item)} sendBusy={sendingId === item.entity_id}
          sendDisabled={addBusy || !(props.mode === 'browse' ? props.onCreateCanvas : props.onAddToCanvas)}
          sendLabel={props.mode === 'canvas' ? props.addLabel ?? '发送到画布' : '发送到画布'}
          onEdit={() => openEdit(item.entity_id)}
          onRename={() => openRename(item.entity_id, item.name)}
          onDelete={() => setDeleting(item)} />)}
      </div>}
      {loadingMore && <CatalogGridSkeleton kind={type === 'character' ? 'character' : 'landscape'} surface={browse ? 'page' : 'canvas'}
        count={browse ? type === 'character' ? 6 : 4 : type === 'character' ? 3 : 2} className={browse ? 'mt-7' : 'mt-3'} />}
      {page && !loadingMore && !loading && <ListPaginationFooter hasMore={Boolean(page.has_more && page.next_cursor)}
        hasItems={Boolean(page.items?.length)} loadingMore={loadingMore || loading} error={loadMoreError}
        onLoadMore={() => void loadMore()} />}
    </div>
    {/* 画布底栏沿用 Skill 的高度与圆角，窄屏换行时仍保持左右操作分组。 */}
    {!hideSelection && draftItems.length > 0 && <div className={browse
      ? 'pointer-events-none fixed bottom-4 left-[calc((100%+var(--workspace-sidebar-width,0px))/2)] z-20 flex w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 justify-center'
      : 'flex min-h-[57px] w-full shrink-0 items-center rounded-b-lg border-t bg-popover px-4 py-3'}>
      <ActionBar aria-label="Entity 批量操作" className={browse ? 'max-w-full gap-2 px-2 py-1.5 shadow-lg' : 'w-full justify-between gap-2 rounded-none border-0 bg-transparent p-0 shadow-none'}>
        <div className={browse ? 'contents' : 'flex shrink-0 items-center gap-2'}>
          <Button type="button" variant="ghost" size="icon-sm" aria-label="取消全部选择" disabled={addBusy} onClick={() => setDraftItems([])}><IconX size={18} aria-hidden /></Button>
          <span role="status" className="whitespace-nowrap px-2 text-sm text-foreground">已选择 {draftItems.length} 项</span>
        </div>
        <div className={browse ? 'contents' : 'ml-auto flex shrink-0 items-center gap-2'}>
          {browse ? <CanvasConvertButton label="新建画布添加" selectedCount={draftItems.length} loading={addBusy} disabled={!props.onCreateCanvas} onClick={() => void addSelectedToCanvas()} />
            : <><CanvasConvertButton className="bg-[#f1f2f5] text-[#1f2230] hover:bg-[#e7e8ee]" label={props.addLabel ?? '添加到画布'} selectedCount={draftItems.length} loading={addBusy} disabled={!props.onAddToCanvas} onClick={() => void addSelectedToCanvas()} />
              {props.onConfirm && <Button type="button" size="sm" className="bg-[#1f2230] text-white hover:bg-[#2b2f40]" disabled={props.confirmBusy} onClick={() => { void props.onConfirm?.(draftItems) }}><IconMessagePlus size={16} aria-hidden />添加到对话</Button>}</>}
        </div>
      </ActionBar>
    </div>}
    <DeleteConfirmDialog open={Boolean(deleting)} busy={deleteBusy} compact title="删除主体"
      onClose={() => setDeleting(null)} onConfirm={confirmDelete}>
      确定删除“{deleting?.name}”吗？此操作无法撤销。
    </DeleteConfirmDialog>
  </div>
}
