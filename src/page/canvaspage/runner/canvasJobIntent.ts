// 按画布和 Job 身份保存删除意图及明确不存在的任务，阻止迟到回执和历史恢复重新落图。
import { chatStorageKey, readChatStorage, writeChatStorage } from '../chat/chatStorage'

type JobScope = { canvasProjectId?: string; canvasFlowId?: string }

// 暴露统一存储键供删除和刷新边界复用。
export function jobIntentKey(scope: JobScope, jobId: string): string {
  return chatStorageKey('canvas-job-intent', scope.canvasProjectId ?? '', scope.canvasFlowId ?? '', jobId)
}

// 只有服务端确认不存在的任务需要在加载旧画布时解除正式节点的等待状态。
export function isJobNotFound(scope: JobScope, jobId: string): boolean {
  return readChatStorage(jobIntentKey(scope, jobId)) === 'not_found'
}

// 删除和任务不存在都独立于 Chat 会话，画布节点和 Chat 回执使用同一标识。
export function isJobSuppressed(scope: JobScope, jobId: string): boolean {
  const intent = readChatStorage(jobIntentKey(scope, jobId))
  return intent === true || intent === 'not_found'
}

// 先记录拦截再移除占位；撤销和重做只能改变用户删除意图，不能重新启用不存在的任务。
export function setJobSuppression(scope: JobScope, jobId: string, suppressed: boolean | 'not_found'): boolean {
  if (suppressed !== 'not_found' && isJobNotFound(scope, jobId)) return true
  return writeChatStorage(jobIntentKey(scope, jobId), suppressed)
}
