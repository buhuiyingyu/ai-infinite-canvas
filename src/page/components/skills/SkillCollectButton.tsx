// Skill 卡片与详情共用的收藏星标，状态与请求由所属页面管理。
import { IconStar, IconStarFilled } from '@tabler/icons-react'
import { cn } from 'cn'
import { Button } from '@/components/AppButton'

type Props = {
  collected?: boolean
  loading?: boolean
  disabled?: boolean
  label?: string
  className?: string
  onClick: () => void
}

// 两处收藏均使用半透明背景（含选中态）；默认保留描边，卡片入口通过 className 去掉描边。
// 卡片可传入包含 Skill 名称的无障碍标签，请求状态仍由页面管理。
export function SkillCollectButton({ collected, loading, disabled, label, className, onClick }: Props) {
  const action = collected ? '取消收藏' : '收藏'
  return <Button variant="outline" size="icon-sm" loading={loading} disabled={disabled}
    className={cn('bg-background/70 hover:bg-background/85 aria-pressed:bg-background/70 aria-pressed:hover:bg-background/85', className)}
    aria-label={label || action} title={label || action} aria-pressed={Boolean(collected)} onClick={onClick}>
    {!loading && (collected ? <IconStarFilled aria-hidden className="size-4 text-amber-400" /> : <IconStar aria-hidden className="size-4 text-muted-foreground" />)}
  </Button>
}
