// 协调节点的显式任务重试、请求互斥及冲突刷新；原任务输入和重试去重由服务端负责。
import { retryCanvasGeneration, queryCanvasJobs, type CanvasGenerationKind } from '@/api/canvasGeneration'
import { fetchServerFlow } from '@/api/flows'
import { useRFStore } from '@/stores/canvasStore'
import { useUIStore } from '@/stores/uiStore'
import { toast } from '@/components/toast'
import type { GraphNode } from '../graphDocument'
import { chatStorageKey } from '../chat/chatStorage'
import { canvasSubmissionKey, isCanvasSubmissionLocked, releaseCanvasSubmission, useCanvasSubmissionState } from './canvasGeneration'
import { discardMissingCanvasJobs, reconcileRetriedCanvasJob, type CanvasJobScope } from './canvasJobs'
import { hasJobNotFound } from './canvasJobPolling'
import { generationErrorDetail } from './generationError'

// 运行态绑定优先于加载时的原始节点；保存刷新后则从原始协议读取真实任务 ID。
export function currentCanvasJobId(nodeId: string): string | null | undefined {
  const node = useRFStore.getState().nodes.find(value => value.id === nodeId)
  return node && (node.data.jobId as string | undefined ?? (node.data.graphNode as GraphNode | undefined)?.status.job_id)
}

// 404／409 后只查询当前节点任务。仅查询明确返回 not_found 时清理该任务，重试错误本身不触发清理。
async function refreshCurrentJob(nodeId: string, kind: CanvasGenerationKind, previousJobId: string, scope: CanvasJobScope,
  isCurrent: () => boolean): Promise<void> {
  const flow = await fetchServerFlow(scope.canvasFlowId!)
  if (!isCurrent() || flow.ownerId !== scope.canvasProjectId) return
  const node = flow.data.nodes.find(value => value.id === nodeId)
  const jobId = node?.status.job_id
  if (!jobId) return
  const response = await queryCanvasJobs(scope.canvasFlowId!, [jobId])
  if (!isCurrent()) return
  const item = response.items.find(value => value.job_id === jobId && value.flow_id === scope.canvasFlowId)
  if (!item) {
    if (hasJobNotFound(response, scope.canvasFlowId!, jobId)) discardMissingCanvasJobs(scope, [jobId])
    return
  }
  await reconcileRetriedCanvasJob({ nodeId, kind, previousJobId, jobId, state: item.state, item }, scope)
}

// 每次点击用同一节点 ID 和当时绑定的任务 ID 重试一次，请求失败保留原绑定。
// 身份切换后丢弃回执，切换画布则保留受理日志。
export async function retryCanvasJob(kind: CanvasGenerationKind, nodeId: string): Promise<void> {
  const ui = useUIStore.getState()
  const projectId = ui.currentProject?.id
  const flowId = ui.currentFlow.id
  if (ui.viewOnly) throw new Error('只读模式不可操作')
  if (!projectId || !flowId) throw new Error('当前画布尚未就绪')
  const previousJobId = currentCanvasJobId(nodeId)
  if (!previousJobId) throw new Error('当前节点没有任务 ID，请通过下方发送重新提交')
  const key = canvasSubmissionKey(projectId, flowId, nodeId, kind)
  if (isCanvasSubmissionLocked(key)) return
  const identity = chatStorageKey('canvas-job-retry', projectId, flowId, nodeId)
  const scope = { canvasProjectId: projectId, canvasFlowId: flowId }
  // 锁使用既有提交表，但不切换成新生成的覆盖层；重试按钮保持原位显示加载。
  useCanvasSubmissionState.setState({ [key]: false })
  // 请求作用域沿用浏览器身份键，旧用户响应不能写入新用户日志。
  const sameIdentity = () => identity === chatStorageKey('canvas-job-retry', projectId, flowId, nodeId)
  // 错误与冲突刷新只作用于仍绑定原任务的当前节点。
  const isCurrent = () => sameIdentity() && useUIStore.getState().currentProject?.id === projectId
    && useUIStore.getState().currentFlow.id === flowId && currentCanvasJobId(nodeId) === previousJobId
  try {
    const result = await retryCanvasGeneration(previousJobId, nodeId)
    if (!sameIdentity()) return
    await reconcileRetriedCanvasJob({ nodeId, kind, previousJobId, jobId: result.job_id, state: result.state,
      ...(result.state === 'success' ? { item: result } : {}) }, scope)
  } catch (error) {
    if (!isCurrent()) return
    // 重试异常属于浏览器错误，不写服务端 failed，不用错误响应中的 null 清空任务 ID。
    useRFStore.getState().patchNodeDataWithoutHistory(nodeId, { generationError: generationErrorDetail(error, 'retry') })
    const status = (error as { status?: number }).status
    if (status === 404 || status === 409) {
      toast(error instanceof Error ? error.message : '任务暂不可用', 'error')
      try { await refreshCurrentJob(nodeId, kind, previousJobId, scope, isCurrent) }
      catch { /* 刷新失败保留原重试错误及节点编辑，用户可稍后再次操作。 */ }
    }
    throw error
  } finally {
    releaseCanvasSubmission(key)
  }
}
