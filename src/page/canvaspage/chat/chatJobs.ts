// Chat 实时和历史共享正式清单落位与画布唯一 Job 查询入口。
import type { ChatMessage } from '@/stores/chatRuntimeStore'
import type { MusePart } from '@/api/museChatProtocol'
import { trackCanvasJob, type CanvasJobReceipt, type CanvasJobScope } from '../runner/canvasJobs'
import { readMusePartJobs } from './museCanvasAdapter'
import { syncGenerationChecklists } from './chatChecklistCanvas'
import { findBlockingChatCancellation } from './chatCancellationState'
// 逐项受理即登记真实 Job，清单任务必须命中已有正式节点。
export function applyChatJob(job: CanvasJobReceipt | readonly CanvasJobReceipt[] | null, scope: CanvasJobScope): Promise<void> {
  return job ? trackCanvasJob(job, scope) : Promise.resolve()
}
// 接入公开卡片先落位正式节点，再由流控制器同步已受理 Job。
export function applyChatParts(parts: MusePart[], scope: import('../canvasNodeFocus').CanvasNodeInsertion): void {
  syncGenerationChecklists(parts, scope)
}
// 历史按原轮次恢复；当前取消仅登记归属，接口确认恢复的失败轮次正常补位与查询。
export function reconcileChatJobs(messages: ChatMessage[], scope: CanvasJobScope): void {
  const active = messages.filter(message => !scope.sessionKey || !findBlockingChatCancellation(scope.sessionKey, message.runId))
  syncGenerationChecklists(active.flatMap(message => message.parts ?? []), { ...scope, origin: 'restore' })
  for (const message of messages) void applyChatJob(readMusePartJobs(message.parts ?? []), { ...scope, runId: message.runId, origin: 'restore' })
}
