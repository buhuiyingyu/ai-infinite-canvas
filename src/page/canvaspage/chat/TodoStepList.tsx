// Todo 浮层中的步骤列表：左侧状态图标、右侧原文，长清单独立滚动。
import { IconCircle, IconCircleCheck, IconCircleX, IconClock, IconLoader2 } from '@tabler/icons-react'
import { cn } from 'cn'
import type { RefObject } from 'react'
import type { MuseTodoItem } from '@/api/museChatProtocol'

type Props = {
  items: MuseTodoItem[]
  currentItemId?: string
  waiting: boolean
  waitingIds?: string[]
  listRef: RefObject<HTMLUListElement | null>
  onInteract: () => void
}
const statusLabels = { pending: '待处理', in_progress: '进行中', completed: '已完成', abandoned: '已终止' }
const statusIcons = { pending: IconCircle, in_progress: IconLoader2, completed: IconCircleCheck, abandoned: IconCircleX }

// 人工停点使用静态时钟；行状态仍以接口为准，不把已完成项重新标为运行中。
export function TodoStepList({ items, currentItemId, waiting, waitingIds, listRef, onInteract }: Props) {
  return <ul ref={listRef} aria-label="任务清单" tabIndex={0} onWheel={onInteract} onTouchStart={onInteract} onKeyDown={onInteract}
    className="min-h-0 overflow-y-auto overscroll-contain px-4 py-3 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-200">
    {items.map(item => {
      const awaiting = waiting && (item.status === 'in_progress' || (item.status === 'pending' && waitingIds?.includes(item.id)))
      const active = item.status === 'in_progress' || awaiting
      const Icon = awaiting ? IconClock : statusIcons[item.status]
      return <li key={item.id} aria-current={item.id === currentItemId ? 'step' : undefined}
        className={cn('tc-todo-progress__row flex items-start gap-2.5 py-1.5 text-[13px] leading-[18px]', active ? 'font-semibold text-[#252932]' : 'font-normal text-[#8d96a8]')}>
        <Icon aria-hidden size={16} className={cn('mt-px shrink-0', active && 'text-[#8b5cf6]', item.status === 'in_progress' && !waiting && 'animate-spin motion-reduce:animate-none')} />
        <span className="min-w-0 wrap-anywhere"><span className="sr-only">{awaiting ? '等待确认' : statusLabels[item.status]}：</span>{item.content}</span>
      </li>
    })}
  </ul>
}
