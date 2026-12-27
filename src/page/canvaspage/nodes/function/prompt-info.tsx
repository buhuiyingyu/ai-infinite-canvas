// 集中处理提示词及主体描述的弹窗、空内容提示、剪贴板复制和画布事件隔离。
import { useRef, useState, type ReactNode, type SyntheticEvent, type MouseEvent } from 'react'
import { IconCopy } from '@tabler/icons-react'
import { Button } from '@/components/AppButton'
import { Hint } from '@/components/ui/hint'
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/components/ui/popover'
import { toast } from '@/components/toast'
import type { NodeActionModule } from './types'

// 阻止弹窗交互传播到画布，避免触发节点选择、拖动或全局快捷键。
function stopCanvasEvent(event: SyntheticEvent): void {
  event.stopPropagation()
}

// 触发器按实际图文状态使用节点工具条尺寸；弹窗仍距操作条 6px，保留复制及无障碍名称。
export function NodePromptInfo({ prompt, promptKind, label = '查看提示词', icon, display = 'icon', disabled = false }: { prompt?: string; promptKind?: 'description'; label?: string; icon?: ReactNode; display?: 'icon' | 'icon-label'; disabled?: boolean }) {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const hasPrompt = Boolean(prompt?.trim())
  const iconOnly = display === 'icon' && Boolean(icon)
  const contentName = promptKind === 'description' ? '描述' : '提示词'

  // 按操作条外边缘计算间距，避免按钮内缩吃掉 6px；独立使用组件时仍以触发按钮定位。
  const getPopoverAnchor = () => triggerRef.current?.closest<HTMLElement>('.canvas-node-top-toolbar') ?? triggerRef.current

  // 空内容只提示对应文案，不打开弹窗，也不从其他节点字段补值。
  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen && !hasPrompt) {
      toast(promptKind === 'description' ? '暂无描述' : '没有 prompt', 'info')
      return
    }
    setOpen(nextOpen)
  }

  // 复制未经修剪的原始内容，按提示词或描述反馈系统剪贴板写入结果。
  const copyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(prompt || '')
      toast(`${contentName}已复制`, 'success')
    } catch {
      toast(`复制${contentName}失败`, 'error')
    }
  }

  // 复制按钮先隔离画布点击，再启动系统剪贴板写入。
  const handleCopyClick = (event: MouseEvent<HTMLButtonElement>) => {
    stopCanvasEvent(event)
    void copyPrompt()
  }

  const trigger = <span className="inline-flex">
      <PopoverTrigger render={<Button ref={triggerRef} variant="ghost" size={iconOnly ? 'icon-sm' : 'sm'} data-icon-only={iconOnly ? '' : undefined} className="nodrag nopan" aria-label={label} disabled={disabled} onPointerDown={stopCanvasEvent} onClick={stopCanvasEvent} />}>
        {icon}{!iconOnly && label}
      </PopoverTrigger>
    </span>

  return <Popover open={open && hasPrompt} onOpenChange={handleOpenChange}>
    {display === 'icon' ? trigger : <Hint content={label} side="bottom">{trigger}</Hint>}
    <PopoverContent anchor={getPopoverAnchor} align="end" side="bottom" sideOffset={6} className="nodrag nopan nowheel max-w-[calc(100vw-24px)] border-0 bg-[#1F2230] text-white ring-0 shadow-[0_12px_28px_rgba(34,39,60,0.16)]" onPointerDown={stopCanvasEvent} onClick={stopCanvasEvent} onKeyDown={stopCanvasEvent}>
      <PopoverTitle className="text-[11.5px]/4 text-white/[0.62]">{promptKind === 'description' ? '主体描述' : '节点提示词'}</PopoverTitle>
      <div className="max-h-64 overflow-y-auto whitespace-pre-wrap break-words text-[12.5px]/5 select-text">{prompt}</div>
      <Button variant="ghost" size="icon-sm" type="button" className="self-end bg-[#1F2230] text-white hover:bg-[#333] hover:text-white" aria-label={`复制${contentName}`} title={`复制${contentName}`} onClick={handleCopyClick}><IconCopy size={16} aria-hidden /></Button>
    </PopoverContent>
  </Popover>
}

// 将专用弹窗组件绑定为查看提示词按钮的执行模块。
export const promptInfoAction: NodeActionModule = { Toolbar: NodePromptInfo }
