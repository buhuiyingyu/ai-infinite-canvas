// 展示聊天标题，不追加会话加载文案、错误详情和重试操作。
import { SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { IconMessage } from '@tabler/icons-react'

// 标题顶部留白 12px，与下移后的关闭按钮居中对齐；加载状态由消息区展示。
export function ChatSessionHeader() {
  return <SheetHeader className="!pt-3 !pb-2">
    <SheetTitle className="flex items-center gap-1.5 !text-sm leading-5"><IconMessage size={14} className="shrink-0" aria-hidden="true" />AI 对话</SheetTitle>
  </SheetHeader>
}
