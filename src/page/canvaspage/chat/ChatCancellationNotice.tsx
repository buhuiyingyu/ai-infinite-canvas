// 将本轮取消回执映射到共用状态行，任务恢复后的操作由正常停止按钮承接。
import { ChatSubmissionNotice } from './ChatSubmissionNotice'
import type { ChatCancellationState } from './chatCancellationState'

// 仅在接口已确认原任务继续执行时选择恢复提示，不展示取消请求的内部错误详情。
export function ChatCancellationNotice({ record }: { record: ChatCancellationState }) {
  const status = record.status === 'failed' ? (record.resumedRunId ? 'cancel-resumed' : 'cancel-failed') : record.status
  return <ChatSubmissionNotice status={status} />
}
