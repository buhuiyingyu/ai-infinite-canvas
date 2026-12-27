// 展示空间页与画布浮层共用的资产媒体、接口时长角标、登记标记及下载管理操作。
import React from 'react'
import { IconCheck, IconDots, IconDownload, IconPhoto, IconPlayerPlayFilled, IconTrash, IconVideo } from '@tabler/icons-react'
import { cn } from 'cn'
import type { AssetPageItem } from '@/api/assets'
import { Button } from '@/components/AppButton'
import { Card } from '@/components/ui/card'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Hint } from '@/components/ui/hint'
import { downloadMedia } from './downloadMedia'
import { FaceAuditIcon } from '@/page/components/FaceAuditIcon'
import type { ArchiveMediaKind } from './AssetKindFilter'
import ArchiveAudioPlayer from './ArchiveAudioPlayer'

// 空间页与画布浮层共用档案菜单，下载时保留档案名称并按需从原链接补后缀。
function ArchiveMediaActions({ asset, onDelete, deleteBusy }: {
  asset: AssetPageItem
  onDelete?: () => void
  deleteBusy: boolean
}) {
  const [menuOpen, setMenuOpen] = React.useState(false)
  const [downloading, setDownloading] = React.useState(false)
  // 按档案规则发起下载，收起菜单并在浏览器接管或失败后恢复按钮。
  const handleDownload = async () => {
    const { publicUrl, metaData } = asset.mediaDetail
    if (downloading || !publicUrl) return
    setMenuOpen(false)
    setDownloading(true)
    try {
      // 档案没有独立格式字段，只有名称为空时才使用链接中的完整文件名。
      await downloadMedia({
        url: publicUrl,
        name: typeof metaData?.fileName === 'string' ? metaData.fileName : undefined,
        useUrlExtension: true,
      })
    } finally {
      setDownloading(false)
    }
  }
  // 角落控件独立定位，不占媒体下方空间；点击不冒泡到整卡勾选。
  return <>
    {asset.isAssetRegistered === true && <Hint content="人脸审核通过">
      <span role="img" aria-label="人脸审核通过" tabIndex={0} onClick={(event) => event.stopPropagation()}
        className="absolute bottom-1 left-1 z-10 inline-flex size-7 items-center justify-center rounded-md text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><FaceAuditIcon size={18} aria-hidden /></span>
    </Hint>}
    <div className={cn('absolute bottom-1 right-1 z-10 opacity-0 pointer-events-none transition-opacity duration-150 motion-reduce:transition-none group-hover:opacity-100 group-hover:pointer-events-auto group-has-[:focus-visible]:opacity-100 group-has-[:focus-visible]:pointer-events-auto [@media(hover:none)]:opacity-100 [@media(hover:none)]:pointer-events-auto', (menuOpen || downloading) && 'opacity-100 pointer-events-auto')} onClick={(event) => event.stopPropagation()}>
      <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
        <DropdownMenuTrigger render={<Button type="button" variant="ghost" size="icon-sm" loading={downloading} aria-label={downloading ? '创作档案下载中' : '创作档案操作'} className="bg-background/90 shadow-none hover:bg-background">{!downloading && <IconDots size={16} aria-hidden />}</Button>} />
        <DropdownMenuContent align="end" className="w-max min-w-0 border-0 ring-0 shadow-[0_12px_28px_rgba(34,39,60,0.16)]">
          <DropdownMenuItem disabled={!asset.mediaDetail.publicUrl || downloading} onClick={() => void handleDownload()}><IconDownload aria-hidden />下载</DropdownMenuItem>
          <DropdownMenuItem variant="destructive" disabled={!onDelete || deleteBusy} onClick={onDelete}><IconTrash aria-hidden />删除</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  </>
}

// 图片不显示类型角标；音视频时长仅取接口秒数，缺失或无效时保留图标、不显示占位时间。
function ArchiveMediaBadge({ kind, duration }: { kind: ArchiveMediaKind; duration?: number | null }) {
  if (kind === 'image') return null
  const seconds = typeof duration === 'number' && Number.isFinite(duration) && duration >= 0 ? Math.floor(duration) : null
  const time = seconds === null ? null : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
  const label = kind === 'video' ? '视频' : '音频'
  return <span className="asset-center-panel-card-kind-badge" aria-label={time === null ? label : `${label}时长 ${time}`}>
    {kind === 'video' ? <IconPlayerPlayFilled size={9} aria-hidden />
      : <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 10.5v3 M8 7v10 M12 8v8 M16 4v16 M20 10v4" />
      </svg>}
    {time}
  </span>
}

// 展示媒体与音频控制；画布卡片使用原型的 10px 圆角，选择状态及紫色描边保持不变。
export default function ArchiveMediaCard({ asset, kind, selected = false, onToggleSelect, onDelete, deleteBusy = false }: {
  asset: AssetPageItem
  kind: ArchiveMediaKind
  mode: 'page' | 'canvas'
  selected?: boolean
  onToggleSelect?: () => void
  onDelete?: () => void
  deleteBusy?: boolean
}) {
  const { publicUrl: url, thumbnailUrl } = asset.mediaDetail
  return <Card onClick={onToggleSelect} className={cn('asset-center-panel-card-item group relative gap-0 overflow-hidden p-0 in-[.canvas-side-assets]:rounded-[10px]', onToggleSelect && 'cursor-pointer', selected && 'ring-2 ring-[#7b5bff]')}>
    <ArchiveMediaBadge kind={kind} duration={asset.mediaDetail.duration} />
    {onToggleSelect && <Button type="button" variant={selected ? 'default' : 'ghost'} size="icon-xs"
      aria-label={selected ? '取消选择创作档案' : '选择创作档案'} aria-pressed={selected}
      onClick={(event) => { event.stopPropagation(); onToggleSelect() }}
      className={cn('archive-media-select absolute z-10 transition-opacity', selected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 group-has-[:focus-visible]:opacity-100 max-md:opacity-100 [@media(hover:none)]:opacity-100 group-has-[[data-slot=dropdown-menu-trigger]:hover]:not-focus-visible:opacity-0!')}>
      {selected && <IconCheck size={13} stroke={2.2} className="size-[13px]" aria-hidden />}
    </Button>}
    {kind === 'image' && <div className="asset-center-panel-card-media relative bg-muted">
      {thumbnailUrl || url ? <img src={thumbnailUrl || url || undefined} alt="创作档案图片" draggable={false} className="asset-center-panel-card-image object-cover" />
        : <IconPhoto size={28} aria-hidden className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-muted-foreground" />}
    </div>}
    {kind === 'video' && <div className="asset-center-panel-card-media relative bg-muted">
      {url || thumbnailUrl ? <video className="asset-center-panel-card-video" src={url || undefined} poster={thumbnailUrl || undefined}
        aria-label="创作档案视频" muted loop playsInline draggable={false}
        onMouseEnter={(event) => { if (url) void event.currentTarget.play().catch(() => {}) }}
        onMouseLeave={(event) => { event.currentTarget.pause(); event.currentTarget.currentTime = 0 }}
      /> : <IconVideo size={28} aria-hidden className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-muted-foreground" />}
    </div>}
    {kind === 'audio' && <ArchiveAudioPlayer key={url ?? ''} url={url} duration={asset.mediaDetail.duration} />}
    <ArchiveMediaActions asset={asset} onDelete={onDelete} deleteBusy={deleteBusy} />
  </Card>
}
