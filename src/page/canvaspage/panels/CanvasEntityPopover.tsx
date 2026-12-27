// 画布导航与节点入口共用主体面板的开关、弹窗层级和焦点边界。
import type { ReactNode } from 'react'
import { cn } from 'cn'
import { Popover, PopoverContent } from '@/components/ui/popover'
import { useEntityEditor } from '@/page/components/entity/EntityEditorProvider'

// 管理弹窗独占关闭操作；允许入口仅定制外壳样式，不改变关闭、焦点及列表挂载规则。
export function CanvasEntityPopover({ open, onOpenChange, side, trigger, children, className }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  side: 'top' | 'bottom'
  trigger: ReactNode
  children: ReactNode
  className?: string
}) {
  const { managementOpen } = useEntityEditor()
  return <Popover open={open} onOpenChange={(next, details) => {
    if (!next && managementOpen) {
      details.cancel()
      return
    }
    onOpenChange(next)
  }}>
    {trigger}
    {/* 面板低于模态弹窗及遮罩。真正关闭时立即卸载目录，退场外壳不保留空描边。 */}
    <PopoverContent align="start" side={side} sideOffset={8} positionerClassName="z-30"
      className={cn('w-[min(440px,calc(100vw-24px))] gap-0 p-0 data-closed:hidden!', className)}>
      {open && children}
    </PopoverContent>
  </Popover>
}
