// 在对话历史之外标明本地提交，保留原始内容供核对，不根据相似正文认领服务端消息。
import type { ChatMessage } from '@/stores/chatRuntimeStore'

// 附件仅展示本地名称，避免在异常提示中重复挂载预览、生成卡片和任务动作。
export function ChatUnconfirmedSubmission({ message }: { message: ChatMessage }) {
  const stopped = message.submission?.status === 'cancel-unknown'
  const label = stopped ? '取消结果未确认' : '发送结果待确认'
  return (
    <div role="status" aria-label={label} data-slot="chat-unconfirmed"
      className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
      <p>{stopped ? '取消结果未确认，后台任务可能仍在执行。' : '发送结果待确认，请核对对话记录。'}</p>
      {message.submission?.error && <p>{message.submission.error}</p>}
      <details className="mt-1 text-xs leading-5">
        <summary className="cursor-pointer">查看本地提交</summary>
        <p className="whitespace-pre-wrap wrap-anywhere">{message.content}</p>
        {message.skills?.map(skill => <p key={skill.key}>{skill.name}</p>)}
        {message.assets?.map((asset, index) => <p key={index}>{asset.title}</p>)}
      </details>
    </div>
  )
}
