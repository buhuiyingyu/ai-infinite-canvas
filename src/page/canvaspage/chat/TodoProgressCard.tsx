// 用居中步骤胶囊打开 Todo 浮层，保留真实进度和人工停点动作，不挤动消息布局。
import { Button } from '@/components/AppButton'
import { Collapsible, CollapsibleContent } from '@/components/ui/collapsible'
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/components/ui/popover'
import { IconChevronDown, IconCircle, IconCircleCheck, IconCircleX, IconClock, IconLoader2 } from '@tabler/icons-react'
import { cn } from 'cn'
import { useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { MuseTodoCard } from '@/api/museChatProtocol'
import { ChatTaskDockContext } from './ChatTaskDockContext'
import { TodoStepList } from './TodoStepList'
import { getTodoProgressSummary } from './todoProgress'

export type TodoProgressCardProps = Pick<MuseTodoCard, 'items' | 'status' | 'waiting_ids' | 'read_only'> & {
  defaultOpen?: boolean
  open?: boolean
  automatic?: boolean
  actionKey?: string
  submitting?: boolean
  onOpenChange?: (open: boolean) => void
  footer?: ReactNode
  loadingPaused?: boolean
}
const progressIcons = { pending: IconCircle, running: IconLoader2, waiting: IconClock, completed: IconCircleCheck, stopped: IconCircleX }

// 服务端可能整卡清除动作，收起期间保留最后一帧内容供测量，立即阻断鼠标和键盘交互。
function TodoActionFooter({ footer }: { footer: ReactNode }) {
  const [lastFooter, setLastFooter] = useState(footer)
  useLayoutEffect(() => {
    if (footer) setLastFooter(footer)
  }, [footer])
  if (!footer && !lastFooter) return null
  return <Collapsible open={Boolean(footer)} inert={!footer} className="shrink-0">
    <CollapsibleContent className="tc-todo-progress__actions overflow-hidden">
      <div className="border-t border-[#e8eaf1] px-4 py-3">{footer || lastFooter}</div>
    </CollapsibleContent>
  </Collapsible>
}

// 展示计划进度，本次按钮加载结束后收起详情，计划退场时沿用宿主的焦点处理。
export function TodoProgressCard({ items, status, waiting_ids, read_only, loadingPaused = false, defaultOpen = false, open: controlledOpen, automatic, actionKey, submitting, onOpenChange, footer }: TodoProgressCardProps) {
  const [localOpen, setLocalOpen] = useState(defaultOpen)
  const { closing, dismissing } = useContext(ChatTaskDockContext)?.todo ?? {}
  const open = !closing && (controlledOpen ?? localOpen)
  const setOpen = onOpenChange ?? setLocalOpen
  const anchorRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const interacted = useRef(false)
  const pendingAction = useRef<string | undefined>(undefined)
  useLayoutEffect(() => {
    // 受理或失败都结束加载，不等待后续订阅。切换计划或停点时不收起新浮层。
    const finished = pendingAction.current && pendingAction.current === actionKey && !submitting
    pendingAction.current = submitting ? actionKey : undefined
    if (finished) {
      interacted.current = false
      setOpen(false)
    }
  }, [actionKey, submitting, setOpen])
  const progress = getTodoProgressSummary({ items, status, waiting_ids, read_only })
  const ProgressIcon = progressIcons[progress.state]

  // 每次打开只在入场结束时定位一次；用户已开始阅读或滚动时不抢回位置。
  const revealCurrentStep = (opened: boolean) => {
    if (!opened || interacted.current) return
    const list = listRef.current
    const current = list?.querySelector<HTMLElement>('[aria-current="step"]')
    if (!list || !current) return
    const bounds = list.getBoundingClientRect()
    const row = current.getBoundingClientRect()
    if (row.top < bounds.top || row.bottom > bounds.bottom) list.scrollTop += row.top - bounds.top - (list.clientHeight - row.height) / 2
  }

  // 空历史取消卡仍可展示终态；普通空进度不创建没有内容的浮层。
  if (!items.length && !footer && !dismissing && status !== 'cancelled') return null

  return <div ref={anchorRef} className={cn('tc-todo-progress my-2 flex w-full min-w-0 justify-center font-sans', loadingPaused && '[&_.animate-spin]:[animation-play-state:paused]')}>
    <Popover open={open} onOpenChange={next => {
      if (closing) return
      interacted.current = false
      setOpen(next)
    }} onOpenChangeComplete={revealCurrentStep}>
      <PopoverTrigger render={<Button variant="outline"
        aria-label={`任务 ${items.length} 项，${open ? '收起' : '展开'}`} aria-description={progress.label} title={progress.label}
        className="h-8 max-w-full gap-1.5 rounded-full border-[#dfd6ff] bg-[#fcfbff] px-3 text-xs font-medium text-[#252932] shadow-[0_2px_6px_rgba(114,89,190,0.06)] hover:bg-[#f5f1ff] aria-expanded:bg-[#f5f1ff]" />}>
        <ProgressIcon aria-hidden size={16} className={cn('shrink-0', progress.state === 'running' || progress.state === 'waiting' ? 'text-[#8b5cf6]' : 'text-[#8d96a8]', progress.state === 'running' && 'animate-spin motion-reduce:animate-none')} />
        <span className={cn('min-w-0 truncate', progress.state === 'running' && !loadingPaused && 'tc-chat-activity-running')}>{progress.label}</span>
        <IconChevronDown aria-hidden size={12} className={cn('tc-chat-disclosure-arrow shrink-0 text-[#98a0af]', open && 'rotate-180')} />
      </PopoverTrigger>
      <PopoverContent anchor={anchorRef} side="top" sideOffset={8} positionMethod="fixed" initialFocus={automatic ? false : listRef} finalFocus={closing ? false : undefined}
        className={cn('tc-todo-progress__popup animate-none! duration-300 motion-reduce:duration-0 max-h-[min(380px,var(--available-height))] w-(--anchor-width) max-w-[calc(100vw-24px)] gap-0 overflow-hidden rounded-2xl border border-[#e1e4ef] bg-white p-0 font-sans shadow-[0_8px_24px_rgba(35,43,66,0.10)] ring-0', dismissing && 'duration-[160ms]', loadingPaused && '[&_.animate-spin]:[animation-play-state:paused]')}>
        <PopoverTitle className="sr-only">任务步骤</PopoverTitle>
        <TodoStepList items={items} currentItemId={progress.currentItemId} waiting={progress.state === 'waiting'} waitingIds={waiting_ids}
          listRef={listRef} onInteract={() => { interacted.current = true }} />
        {!items.length ? <p className="px-4 py-3 text-[13px] text-muted-foreground">{progress.label}</p> : null}
        <TodoActionFooter footer={dismissing ? null : footer} />
      </PopoverContent>
    </Popover>
  </div>
}
