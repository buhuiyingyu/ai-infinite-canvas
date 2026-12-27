// 统一聊天活动和问答记录的折叠标题样式与箭头方向。
import type { ReactNode } from 'react'
import { IconChevronDown } from '@tabler/icons-react'
import { CollapsibleTrigger } from '@/components/ui/collapsible'

// 由所属的 Collapsible 管理开合状态，箭头按按钮的展开状态随正文同步旋转。
export function ChatDisclosureTrigger({ children }: { children: ReactNode }) {
  return <CollapsibleTrigger className="group/disclosure flex flex-wrap items-center gap-1.5 rounded-sm text-left text-xs leading-6 text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
    {children}
    <IconChevronDown aria-hidden size={14} className="tc-chat-disclosure-arrow shrink-0 group-aria-expanded/disclosure:rotate-180" />
  </CollapsibleTrigger>
}
