// 渲染节点下方积分插槽、发送与提交反馈，模型参数由 CanvasNodeGenerationControls 展示。
import { Button as ActionIcon } from '@/components/AppButton'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { IconArrowUp, IconLoader2 } from '@tabler/icons-react'
import type { ReactNode } from 'react'

type ControlChipsProps = {
  isRunning: boolean
  submitting?: boolean
  auditing?: boolean
  label?: string
  runDisabledReason?: string
  onRun: () => void
  estimate?: ReactNode
}

// 积分不参与禁用判断；空闲发送采用 AI 会话同款向上箭头，保留禁用提示、审核与提交反馈。
export function ControlChips({ isRunning, submitting = false, auditing = false, label = '执行节点', runDisabledReason, onRun, estimate }: ControlChipsProps) {
  const title = auditing ? '人脸审核中' : submitting ? '提交中' : isRunning ? '执行中' : runDisabledReason || label
  const disabled = submitting || isRunning || Boolean(runDisabledReason)
  return (
    <div className="control-chips flex items-center gap-2 flex-nowrap min-w-0 overflow-hidden">
      <div className="ml-auto flex shrink-0 items-center gap-1.5">
        {estimate}
        <Tooltip>
          {/* 禁用按钮不能聚焦，由外层接收悬停和焦点；内层仍原生禁用，避免误触发送。 */}
          <TooltipTrigger render={<span />} tabIndex={disabled ? 0 : -1} aria-label={disabled ? title : undefined}
            className="inline-flex rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <ActionIcon size="icon" aria-label={title} aria-busy={submitting || isRunning} disabled={disabled} onClick={onRun} variant="default" className="control-chips-run rounded-full bg-linear-to-br from-[#ff4f87] to-[#ff876e] text-white enabled:hover:brightness-95">{submitting || isRunning ? <IconLoader2 size={18} className="animate-spin" /> : <IconArrowUp className="size-[18px]" size={18} aria-hidden />}</ActionIcon>
          </TooltipTrigger>
          <TooltipContent>{title}</TooltipContent>
        </Tooltip>
      </div>
    </div>
  )
}
