// 统一展示发送、等待回复、提交结果及取消反馈，不在界面组件中驱动请求或恢复。
import { IconAlertCircle, IconBan, IconBrain, IconLoader2, IconSend2 } from '@tabler/icons-react'
import type { ChatSubmissionState } from './chatSubmissionState'
import { ChatActivity } from './ChatActivity'

// 受理后等待回复及取消回执只在展示层区分，不写入提交记录。
type NoticeStatus = ChatSubmissionState['status'] | 'thinking' | 'cancel-failed' | 'cancel-resumed'
const labels: Record<NoticeStatus, string> = {
  sending: '发送中', thinking: '正在思考', cancelling: '取消中', cancelled: '取消成功',
  failed: '发送失败', uncertain: '发送结果待确认', 'sync-failed': '消息已发送，本地同步失败',
  'cancel-failed': '取消失败', 'cancel-resumed': '取消失败，任务继续执行中',
  'cancel-unknown': '取消结果未确认',
}

// 在同一行切换发送和思考提示，取消中也使用进行中扫光，终态和错误原文静态展示。
export function ChatSubmissionNotice({ status, error }: { status: NoticeStatus; error?: string }) {
  const label = labels[status]
  if (status === 'sending' || status === 'thinking') {
    return <ChatActivity waitingLabel={label} waitingIcon={status === 'sending' ? IconSend2 : IconBrain} />
  }
  const pending = status === 'cancelling'
  const Icon = pending ? IconLoader2 : status === 'cancelled' ? IconBan : IconAlertCircle
  return <div role="status" aria-label={label} className="my-1 text-xs leading-6 text-muted-foreground">
    <div className="flex items-center gap-1.5">
      <Icon size={15} aria-hidden="true" className={pending ? 'animate-spin motion-reduce:animate-none' : undefined} />
      <span className={pending ? 'tc-chat-activity-running' : undefined}>{label}</span>
    </div>
    {error ? <p className="ml-5">{error}</p> : null}
  </div>
}
