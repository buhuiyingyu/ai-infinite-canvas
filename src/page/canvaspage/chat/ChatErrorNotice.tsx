// 在聊天消息之后、思考提示之前原样展示当前会话错误，不生成标题、解释或操作按钮。
import { IconInfoCircle } from '@tabler/icons-react'
import { Alert, AlertDescription } from '@/components/ui/alert'

// 将错误来源提供的原文作为纯文本展示，保留换行并允许长文本断行，防止 HTML 被执行。
export function ChatErrorNotice({ message }: { message: string }) {
  return <Alert data-slot="chat-error-notice" role="status" aria-live="polite" aria-atomic="true"
    className="min-w-0 gap-y-0 rounded-[10px] border-amber-200 bg-amber-50 px-3 py-2.5 text-foreground shadow-none [&>svg]:row-span-1 [&>svg]:text-amber-700">
    <IconInfoCircle aria-hidden="true" className="size-4" />
    <AlertDescription className="text-sm leading-5 text-foreground whitespace-pre-wrap [overflow-wrap:anywhere]">{message}</AlertDescription>
  </Alert>
}
