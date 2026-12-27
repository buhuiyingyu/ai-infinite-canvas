// 首页轻量主体列表，每次点击添加独立节点，不按主体业务 ID 维护会话选中态。
import React from 'react'
import { IconAt } from '@tabler/icons-react'
import { cn } from 'cn'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { buttonVariants } from '@/components/ui/button'
import { getEntityPage, type EntityPageItem } from '@/api/entity'
import { getEntityImageUrl } from '@/page/components/entity/entityMedia'

// 首页工具栏保留 @ 入口，紧凑无描边浮层支持连续添加同一主体。
export function HomeEntityPicker({ disabled, onSelect }: { disabled: boolean; onSelect: (item: EntityPageItem) => void }) {
  const [open, setOpen] = React.useState(false)
  return <Popover open={open && !disabled} onOpenChange={setOpen}>
    <PopoverTrigger disabled={disabled} aria-label="Entity" title="选择 Entity" className={cn(buttonVariants({ variant: 'ghost', size: 'icon' }), 'size-8 text-[#4a5160]')}><IconAt size={16} aria-hidden /></PopoverTrigger>
    <PopoverContent align="start" className="w-[240px] max-w-[calc(100vw-24px)] gap-1 rounded-xl border-0 bg-white p-2 ring-0 shadow-[0_1px_2px_rgba(30,40,60,0.06),0_10px_28px_rgba(30,40,60,0.12)]" aria-label="选择 Entity">
      {open && !disabled && <HomeEntityList onSelect={onSelect} />}
    </PopoverContent>
  </Popover>
}

// 按真实列表的八行高度展示圆头像和单行名称骨架，减少动态效果时停用脉冲动画。
function HomeEntityListSkeleton() {
  return <div role="status" aria-label="正在加载 Entity" data-entity-loading>
    <div aria-hidden="true" className="animate-pulse motion-reduce:animate-none">
      {[96, 112, 80, 104, 96, 120, 88, 104].map((width, index) => <div key={index} className="flex h-8 items-center gap-2 px-2">
        <span className="size-[18px] shrink-0 rounded-full bg-muted" />
        <span className="h-3 rounded bg-muted" style={{ width }} />
      </div>)}
    </div>
  </div>
}

// 将后端返回的全部来源主体展示为单列；等待时显示骨架，重试或卸载取消旧请求，点击只发起添加。
function HomeEntityList({ onSelect }: { onSelect: (item: EntityPageItem) => void }) {
  const [items, setItems] = React.useState<EntityPageItem[]>([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState('')
  const request = React.useRef<AbortController | null>(null)
  // 不传 scope，由后端统一查询全部来源；直接展示首批结果，不追加分类或分页游标。
  const load = React.useCallback(async () => {
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    setLoading(true); setError('')
    try {
      const response = await getEntityPage({ size: 20 }, controller.signal)
      if (controller.signal.aborted) return
      if (response.code !== 200 || !response.data) throw new Error(response.message || '加载 Entity 失败')
      setItems(response.data.items ?? [])
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : '加载 Entity 失败')
    } finally { if (!controller.signal.aborted) setLoading(false) }
  }, [])
  React.useEffect(() => {
    setItems([])
    void load()
    return () => request.current?.abort()
  }, [load])
  return <>
    <p className="px-2 py-1 text-[11px] text-[#9aa3b2]">引用 Entity（角色 / 产品 / 场景）</p>
    <div className="max-h-64 overflow-y-auto overscroll-contain" aria-busy={loading}>
      {items.map(item => <button key={item.entity_id} type="button" onClick={() => onSelect(item)}
        className="flex h-8 w-full items-center gap-2 rounded-lg px-2 text-left text-[13px] font-normal text-[#1a1d23] hover:bg-[#f7f9fc] focus-visible:bg-[#f7f9fc]">
        <img src={getEntityImageUrl(item.main_view)} alt="" className="size-[18px] shrink-0 rounded-full object-cover" />
        <span className="min-w-0 flex-1 truncate">@{item.name}</span>
      </button>)}
      {error && <p role="alert" className="p-2 text-xs text-destructive">{error}<button type="button" className="ml-2 underline" onClick={() => void load()}>重试</button></p>}
      {loading ? <HomeEntityListSkeleton />
        : !error && !items.length && <p className="p-3 text-center text-xs text-muted-foreground">暂无资产</p>}
    </div>
  </>
}
