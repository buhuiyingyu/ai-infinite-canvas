// 统一画布添加按钮的转换数量提示，并让禁用态仍可查看原因。
import { IconSquarePlus } from '@tabler/icons-react'
import type { ReactNode } from 'react'
import { CANVAS_CONVERT_MAX_IDS } from '@/api/canvasResources'
import { Button } from '@/components/AppButton'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

type Props = {
  label: '添加到画布' | '新建画布添加' | '添加并连接'
  selectedCount: number
  disabled?: boolean
  loading?: boolean
  className?: string
  icon?: ReactNode
  onClick: () => void
}

// 默认使用方框加号，允许入口定制样式与图标；加载时隐藏图标，超限时保留原禁用和数量提示。
export default function CanvasConvertButton({ label, selectedCount, disabled, loading, className, icon = <IconSquarePlus size={16} aria-hidden />, onClick }: Props) {
  const excess = selectedCount - CANVAS_CONVERT_MAX_IDS
  const tip = `单次最多添加 ${CANVAS_CONVERT_MAX_IDS} 项${excess > 0 ? `，请取消 ${excess} 项` : ''}`
  const unavailable = disabled || excess > 0
  const button = <Button type="button" size="sm" className={className} loading={loading} disabled={unavailable} onClick={onClick}>
    {!loading && icon}{label}
  </Button>
  // 外层始终承载提示以保持按钮节点稳定；禁用态再让外层进入键盘顺序。
  const focusable = unavailable || loading
  return <Tooltip>
    <TooltipTrigger render={<span className="inline-flex focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      role={focusable ? 'group' : undefined} aria-label={focusable ? `${label}：${tip}` : undefined}
      tabIndex={focusable ? 0 : undefined}>{button}</span>} />
    <TooltipContent side="top" sideOffset={10}>{tip}</TooltipContent>
  </Tooltip>
}
