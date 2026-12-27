// 提供侧栏产品切换按钮，并在侧栏下方浮层内管理请求、权限状态和跳转。
import React from 'react'
import {
  IconArrowLeft,
  IconChartBar,
  IconCircleCheckFilled,
  IconFileText,
  IconGridDots,
  IconLayoutGrid,
  IconLock,
  IconMovie,
  IconPhoto,
  IconSparkles,
  IconX,
} from '@tabler/icons-react'
import { getPortalProducts, type PortalGroup } from '@/api/portalProducts'
import { Button } from '@/components/AppButton'
import { Popover, PopoverContent, PopoverHeader, PopoverTitle, PopoverTrigger } from '@/components/ui/popover'
import { parsePortalProductsData } from './productData'

const CURRENT_PRODUCT_PATH = import.meta.env.BASE_URL.replace(/\/+$/, '') || '/'

const PRODUCT_ICONS = {
  insight: IconSparkles,
  aio: IconChartBar,
  blog: IconFileText,
  design: IconPhoto,
  play: IconMovie,
}

const PRODUCT_ICON_STYLES = {
  insight: 'bg-violet-100 text-violet-600',
  aio: 'bg-slate-100 text-blue-600',
  blog: 'bg-blue-100 text-blue-600',
  design: 'bg-emerald-100 text-emerald-600',
  play: 'bg-purple-100 text-purple-600',
}

// 对照部署基址判断“当前”，不使用产品权限字段推断当前产品。
function isCurrentProduct(entryPath: string): boolean {
  return (new URL(entryPath, window.location.origin).pathname.replace(/\/+$/, '') || '/') === CURRENT_PRODUCT_PATH
}

// 品牌旁的 30px 按钮以浅紫色提示浮层打开态；固定定位的产品浮层每次打开重新请求。
export default function ProductSwitcher() {
  const anchorRef = React.useRef<HTMLSpanElement>(null)
  const [open, setOpen] = React.useState(false)
  const [groups, setGroups] = React.useState<PortalGroup[] | null>(null)
  const [error, setError] = React.useState('')
  const [retry, setRetry] = React.useState(0)

  React.useEffect(() => {
    if (!open) return
    const controller = new AbortController()
    setGroups(null)
    setError('')
    void getPortalProducts(controller.signal).then(({ data }) => {
      if (!controller.signal.aborted) setGroups(parsePortalProductsData(data))
    }).catch((cause) => {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : '产品列表加载失败')
    })
    return () => controller.abort()
  }, [open, retry])

  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverTrigger render={<Button type="button" variant="ghost" size="icon" className="size-[30px] shrink-0 rounded-[9px] bg-transparent text-[#9aa3b2] transition-[background,color,border-color] duration-150 hover:bg-[#f7f9fc] hover:text-[#4a5160] aria-expanded:border-[#d9ccff] aria-expanded:bg-[#efe9ff] aria-expanded:text-[#7b5bff] aria-expanded:hover:bg-[#efe9ff] aria-expanded:hover:text-[#7b5bff]" aria-label="切换产品" aria-expanded={open} />}>
      <IconGridDots className="size-4" aria-hidden />
    </PopoverTrigger>
    {/* 锚定侧栏品牌行左下角，避免浮层跟随右侧图标按钮偏移。 */}
    <span ref={anchorRef} className="pointer-events-none absolute top-full left-0 size-0 lg:group-data-[collapsed=true]/sidebar:left-4" aria-hidden />
    {/* 固定定位与桌面侧栏共用视口坐标，避免页面滚动时反复补偿文档偏移；仍保留锚点跟踪。 */}
    <PopoverContent anchor={anchorRef} positionMethod="fixed" align="start" side="bottom" sideOffset={0}
      className="max-h-[min(620px,calc(100dvh-80px))] w-[min(580px,calc(100vw-48px))] gap-4 overflow-y-auto rounded-2xl p-5 shadow-xl">
      <PopoverHeader className="flex-row items-center justify-between gap-3">
        <PopoverTitle className="text-lg font-semibold">Aideaon Workspace</PopoverTitle>
        <Button type="button" variant="ghost" size="icon-sm" aria-label="关闭产品切换" onClick={() => setOpen(false)}><IconX size={17} aria-hidden /></Button>
      </PopoverHeader>
      <a href="/" className="inline-flex h-9 self-start items-center gap-1 rounded-lg border px-3 text-sm text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <IconArrowLeft size={16} aria-hidden />欢迎页
      </a>
      {error ? <div role="alert" className="flex items-center gap-3 text-sm"><span>{error}</span><Button variant="outline" onClick={() => setRetry((value) => value + 1)}>重试</Button></div>
        : groups === null ? <p role="status" className="text-sm text-muted-foreground">正在加载产品…</p>
          : groups.length === 0 ? <p className="text-sm text-muted-foreground">暂无产品</p>
            : <div className="space-y-5">{groups.map((group) => <section key={group.code} className="border-t pt-4 first:border-t-0 first:pt-0">
              <h3 className="mb-2 text-sm text-muted-foreground">{group.name}</h3>
              <div className="grid gap-3 sm:grid-cols-2">{group.products.map((product) => {
                const code = product.product_code as keyof typeof PRODUCT_ICONS
                const Icon = PRODUCT_ICONS[code] ?? IconLayoutGrid
                const iconStyle = PRODUCT_ICON_STYLES[code] ?? 'bg-muted text-foreground'
                const current = isCurrentProduct(product.entry_path)
                // 无权限优先于“当前”高亮，订阅到期的当前产品也保持灰色禁用态。
                return <button key={product.product_code} type="button" disabled={current || !product.allowed}
                  className={`relative flex h-[68px] w-full items-start gap-3 rounded-xl border p-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring enabled:hover:bg-muted disabled:cursor-not-allowed ${!product.allowed ? 'border-zinc-200 bg-zinc-100 text-zinc-500' : current ? 'border-violet-300 bg-violet-50' : 'border-border bg-background'}`}
                  onClick={() => window.location.assign(product.entry_path)}>
                  <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${product.allowed ? iconStyle : 'bg-zinc-200 text-zinc-500'}`}><Icon size={19} aria-hidden /></span>
                  <span className="min-w-0 flex-1">
                    <strong className={`block truncate text-sm font-semibold leading-5 ${current && !product.allowed ? 'pr-12' : current || !product.allowed ? 'pr-7' : ''}`} title={product.name}>{product.name}</strong>
                    {/* 空说明也预留一行，避免同组及跨组卡片高低不齐。 */}
                    <span className="mt-1 block h-4 truncate text-xs leading-4 text-muted-foreground" title={product.description ?? undefined}>{product.description}</span>
                  </span>
                  {/* 当前产品也可能被锁定；标题行右侧同时保留两枚图标并对齐名称。 */}
                  {(current || !product.allowed) && <span className="absolute right-3 top-3 flex h-5 items-center gap-1">
                    {current && <IconCircleCheckFilled className={`size-4 shrink-0 ${product.allowed ? 'text-violet-600' : 'text-zinc-500'}`} role="img" aria-label="当前产品" />}
                    {!product.allowed && <IconLock className="size-3.5 shrink-0 text-zinc-500" role="img" aria-label="产品已锁定" />}
                  </span>}
                </button>
              })}</div>
            </section>)}</div>}
    </PopoverContent>
  </Popover>
}
