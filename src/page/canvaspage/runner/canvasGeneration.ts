// 提交节点生成请求，并在收到 jobId 时立即交给统一画布 Job 链路。
import { rebaseSkillRefs } from '@/page/components/skills/inlineSkill'
import { submitCanvasGeneration, type CanvasGenerationKind, type CanvasGenerationNode } from '@/api/canvasGeneration'
import { buildGraphForFlowSave } from '@/lib/flows/flowGraphAdapter'
import { isCanvasUploadPlaceholder, withoutCanvasUploadPlaceholders } from '../import/canvasUploadPlaceholder'
import { useRFStore } from '@/stores/canvasStore'
import { useUIStore } from '@/stores/uiStore'
import { toast } from '@/components/toast'
import { trackCanvasJob } from './canvasJobs'
import { prepareCanvasRequestNode } from './canvasMediaGeneration'
import { setJobSuppression } from './canvasJobIntent'

import { generationErrorDetail } from './generationError'
import type { CanvasSnapshotSave } from '../canvasSaveQueue'
import { create } from 'zustand'
import { requiresFaceAudit } from '../chat/chatAuditMaterials'
import { readCanvasNodeModel } from '../canvasConfigRuntime'
import { auditCanvasRequestMaterials } from './canvasMaterialAudit'

// 按项目、画布、节点和类型隔离请求；true 展示新生成提交层，false 用于重试按钮锁或已受理后的等待。
// 独立于图数据和撤销历史，避免恢复旧图时复活加载状态。
export const useCanvasSubmissionState = create<Record<string, boolean>>(() => ({}))

// 新生成、任务重试和卡片订阅使用同一组身份，未就绪的画布仍按原顺序保留空位。
export function canvasSubmissionKey(projectId: string | null | undefined, flowId: string | null | undefined, nodeId: string, kind: string | undefined): string {
  return JSON.stringify([projectId, flowId, nodeId, kind])
}

// false 仅隐藏提交层，仍持有锁。订阅时读取选择器收到的快照，点击时读取最新状态。
export function isCanvasSubmissionLocked(key: string, state = useCanvasSubmissionState.getState()): boolean {
  return Object.prototype.hasOwnProperty.call(state, key)
}

// 请求结束时只移除自己的键，保留等待期间其他节点新取得的锁。
export function releaseCanvasSubmission(key: string): void {
  const remaining = { ...useCanvasSubmissionState.getState() }
  delete remaining[key]
  useCanvasSubmissionState.setState(remaining, true)
}

// 只从正式节点及其连线构造生成快照；文本操作区可覆盖本轮正文及引用，不修改持久化正文。
function buildRequestNode(flowId: string, projectId: string, nodeId: string, promptDraft?: string, mediaInputsDraft?: CanvasGenerationNode['inputs']['media_inputs']): CanvasGenerationNode {
  const ui = useUIStore.getState()
  // 其他任务仍在排队时占位没有 graphNode，构图与引用准备必须使用同一份过滤结果。
  const live = useRFStore.getState()
  const state = withoutCanvasUploadPlaceholders(live)
  if (live.nodes.length !== state.nodes.length) {
    const pending = new Set(live.nodes.filter(isCanvasUploadPlaceholder).map(node => node.id))
    if (pending.has(nodeId) || live.edges.some(edge => edge.target === nodeId && pending.has(edge.source))
      || mediaInputsDraft?.some(ref => pending.has(ref.id))) throw new Error('生成节点或参考素材尚未就绪，请稍后重新发送')
  }
  const graph = buildGraphForFlowSave({ flowId, projectId, name: ui.currentFlow.name || '未命名', nodes: state.nodes, edges: state.edges })
  const node = graph.nodes.find(item => item.id === nodeId)
  if (!node) throw new Error('当前节点已不存在')
  const { position: _position, size: _size, ...body } = node
  const sourceInputs = body.inputs as CanvasGenerationNode['inputs']
  const inputs = { ...sourceInputs, ...(promptDraft !== undefined ? { prompt: promptDraft, skill_refs: promptDraft === sourceInputs.prompt ? sourceInputs.skill_refs : rebaseSkillRefs(sourceInputs.prompt, promptDraft, sourceInputs.skill_refs) } : {}),
    ...(mediaInputsDraft !== undefined ? { media_inputs: mediaInputsDraft } : {}) }
  const requestNode = { ...body, inputs } as CanvasGenerationNode
  return prepareCanvasRequestNode(requestNode, state.nodes, state.edges)
}

// 主动发送使用新幂等键；正文与草稿引用一起冻结，审核与重试复用同一快照，审核通过后才保存并提交。
// 视频外层能力取本次请求节点的模式原值；文本和图片保持各自固定动作。
export async function submitCanvasJob(kind: CanvasGenerationKind, nodeId: string, promptDraft?: string, options: { waitForCompletion?: boolean; saveSnapshot?: boolean; mediaInputsDraft?: CanvasGenerationNode['inputs']['media_inputs'] } = {}): Promise<void> {
  const ui = useUIStore.getState()
  const projectId = ui.currentProject?.id
  const flowId = ui.currentFlow.id
  if (ui.viewOnly) throw new Error('只读模式不可操作')
  if (!projectId || !flowId) throw new Error('请先保存画布，再生成节点')
  const current = useRFStore.getState().nodes.find(node => node.id === nodeId)
  if (!current) throw new Error('当前节点已不存在')
  if (current.data.saveUnavailable) throw new Error('当前节点不可用，请复制内容后核对画布和访问权限')
  if (current.data.rejectedDeletedId) throw new Error('该节点已被删除，请复制内容到新节点后再发送')
  if (!current.data.generationError && (current.data.status === 'queued' || current.data.status === 'running')) throw new Error('节点已有生成任务，请等待任务结束')
  const interrupted = Boolean(current.data.generationError)
  const key = canvasSubmissionKey(projectId, flowId, nodeId, kind)
  if (isCanvasSubmissionLocked(key)) return
  useCanvasSubmissionState.setState({ [key]: true })
  let requested = false
  // 两种保存路径在真正发出前核对保存期间发现的不可用节点。发出后无回执也不能当作本地构图失败。
  const sendGeneration = (node: CanvasGenerationNode) => {
    if (useRFStore.getState().nodes.some(item => item.data.saveUnavailable &&
      (item.id === nodeId || node.inputs.media_inputs?.some(ref => ref.id === item.id)))) {
      throw new Error('生成节点或参考素材不可用，请核对画布和访问权限')
    }
    requested = true
    return submitCanvasGeneration({ kind, projectId, flowId,
      capabilityKey: kind === 'video' ? node.inputs.capability : kind === 'text' ? 'text_generate' : 'run_node', node, idempotencyKey: crypto.randomUUID() })
  }
  try {
    useRFStore.getState().patchNodeDataWithoutHistory(nodeId, { generationError: null })
    const save = (window as Window & { silentSaveProject?: () => Promise<void> }).silentSaveProject
    if (!save) throw new Error('画布保存功能尚未就绪')
    let snapshotJobId: string | undefined
    // 审核和保存使用同一快照；视频外层能力也读取冻结模式，审核期间的新素材和其他编辑不替换冻结输入。
    const submitSnapshot = async (): Promise<string> => {
      const saveSnapshot = (window as Window & { saveCanvasSnapshot?: CanvasSnapshotSave }).saveCanvasSnapshot
      if (!saveSnapshot) throw new Error('画布快照保存功能尚未就绪')
      const state = withoutCanvasUploadPlaceholders(useRFStore.getState())
      const snapshot = structuredClone({ id: flowId, projectId, name: ui.currentFlow.name || '未命名', nodes: state.nodes, edges: state.edges })
      const request = structuredClone(buildRequestNode(flowId, projectId, nodeId, promptDraft, options.mediaInputsDraft))
      if (request.kind !== kind || request.node_type !== 'task') throw new Error('生成节点类型不匹配')
      if (interrupted) request.status = { state: 'idle', job_id: null, error: null }
      if (requiresFaceAudit(kind, request.inputs.model?.id)) {
        snapshot.nodes = await auditCanvasRequestMaterials(request, snapshot.nodes, projectId, flowId, save)
      }
      if (useUIStore.getState().viewOnly || useUIStore.getState().currentFlow.id !== flowId
        || useUIStore.getState().currentProject?.id !== projectId || !useRFStore.getState().nodes.some(node => node.id === nodeId)
        || request.inputs.media_inputs?.some(ref => !useRFStore.getState().nodes.some(node => node.id === ref.id))) {
        throw new DOMException('审核已取消', 'AbortError')
      }
      // 上游引用及生成参数已冻结；保存回读只补入服务端确认的版本，不重新读取后续编辑。
      return saveSnapshot(snapshot, async saved => {
        const active = useUIStore.getState()
        if (active.viewOnly || active.currentFlow.id !== flowId || active.currentProject?.id !== projectId || !useRFStore.getState().nodes.some(node => node.id === nodeId)
          || request.inputs.media_inputs?.some(ref => !useRFStore.getState().nodes.some(node => node.id === ref.id))) {
          throw new Error('目标或参考节点已删除，或画布已切换，已取消发送')
        }
        const version = saved.data.graph?.nodes.find(node => node.id === nodeId)?.version
        if (typeof version !== 'number') throw new Error('保存回读缺少新节点版本，无法发送')
        request.version = version
        return sendGeneration(request)
      })
    }
    if (options.saveSnapshot || requiresFaceAudit(kind, readCanvasNodeModel(current.data))) snapshotJobId = await submitSnapshot()
    else await save()
    if (!snapshotJobId && (useUIStore.getState().viewOnly || useUIStore.getState().currentFlow.id !== flowId || useUIStore.getState().currentProject?.id !== projectId)) return
    let node = snapshotJobId ? undefined : buildRequestNode(flowId, projectId, nodeId, promptDraft, options.mediaInputsDraft)
    // 普通保存期间可能换成要求审核的模型，最终请求仍必须经过相同门禁。
    if (node && requiresFaceAudit(kind, node.inputs.model?.id)) {
      snapshotJobId = await submitSnapshot()
      node = undefined
    }
    // 查询中断后用户主动新发属于新任务；请求状态重置，不能将旧 Job 的 queued/generating 传入生成接口。
    if (interrupted && node) {
      node.status = { state: 'idle', job_id: null, error: null }
    }
    if (node && (node.kind !== kind || node.node_type !== 'task')) throw new Error('生成节点类型不匹配')
    const jobId = snapshotJobId ?? await sendGeneration(node!)
    const scope = { canvasProjectId: projectId, canvasFlowId: flowId }
    const active = useUIStore.getState().currentFlow.id === flowId && useUIStore.getState().currentProject?.id === projectId
    // 受理途中切换画布仍登记原画布 Job；已删除的目标不得被迟到回执复活。
    if (active && !useRFStore.getState().nodes.some(node => node.id === nodeId)) {
      setJobSuppression(scope, jobId, true)
      return
    }
    if (!active) { void trackCanvasJob({ kind, nodeId, jobId }, scope); return }
    useRFStore.getState().setNodeStatus(nodeId, 'queued', { jobId, taskId: jobId, lastError: null })
    // DAG 可能继续等待查询终态；提交反馈只持续到受理，不能遮住排队和生成状态。
    useCanvasSubmissionState.setState({ [key]: false })
    ui.setDirty(true)
    const completion = trackCanvasJob({ kind, nodeId, jobId }, scope)
    void save().catch(() => toast('任务已受理，但画布保存失败；刷新将从 Job 日志恢复', 'warning'))
    // 依赖调度等待查询结束；保存依旧独立进行，普通发送只等待受理。
    if (options.waitForCompletion) await completion
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return
    // 提交异常仅写浏览器错误，不伪造后端 failed；切换画布后的迟到异常不得污染新画布。
    if (useUIStore.getState().currentFlow.id === flowId && useUIStore.getState().currentProject?.id === projectId) {
      const detail = generationErrorDetail(error, 'submit')
      if (!requested) detail.beforeRequest = true
      useRFStore.getState().patchNodeDataWithoutHistory(nodeId, { generationError: detail })
    }
    throw error
  } finally {
    releaseCanvasSubmission(key)
  }
}
