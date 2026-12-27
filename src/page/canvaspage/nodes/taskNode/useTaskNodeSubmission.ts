// 节点发送、Enter 和重试共用互斥状态。新生成校验当前输入，重试只提交节点 ID 和当前任务 ID。
import { useRef, useState } from 'react'
import { useRFStore } from '@/stores/canvasStore'
import { useUIStore } from '@/stores/uiStore'
import { useCanvasModelCatalogStore } from '@/stores/canvasModelCatalogStore'
import { canvasMaterialAuditKey, useCanvasMaterialAuditStore } from '@/stores/canvasMaterialAuditStore'
import { getModelSelectionReason } from '@/lib/models/canvasModelAvailability'
import { countCanvasRequestMaterials, resolveCanvasCapability } from '../../canvasGenerationState'
import { readCanvasNodeModel } from '../../canvasConfigRuntime'
import { generationErrorDetail, type GenerationErrorDetail } from '../../runner/generationError'
import type { TaskNodeCoreType } from '../taskNodeSchema'
import { currentCanvasJobId, retryCanvasJob } from '../../runner/canvasJobRetry'
import { canvasSubmissionKey, isCanvasSubmissionLocked, useCanvasSubmissionState } from '../../runner/canvasGeneration'

type Options = {
  nodeId: string
  nodeType: TaskNodeCoreType
  status: string
  viewOnly: boolean
  active: boolean
  onRun: () => Promise<void>
}

// 每个节点只建立一份提交状态；操作区隐藏或错误卡片切换时仍保留同一把锁。
export function useTaskNodeSubmission({ nodeId, nodeType, status, viewOnly, active, onRun }: Options) {
  const [submitting, setSubmitting] = useState(false)
  const submittingRef = useRef(false)
  const [submitError, setSubmitError] = useState<GenerationErrorDetail | null>(null)
  const projectId = useUIStore(state => state.currentProject?.id)
  const flowId = useUIStore(state => state.currentFlow.id)
  const auditing = useCanvasMaterialAuditStore(state => Boolean(state[canvasMaterialAuditKey(projectId, flowId, nodeId)]?.controller))
  const response = useCanvasModelCatalogStore(state => state.response)
  const catalogStatus = useCanvasModelCatalogStore(state => state.status)
  const nodes = useRFStore(state => state.nodes)
  const edges = useRFStore(state => state.edges)
  const submissionKey = canvasSubmissionKey(projectId, flowId, nodeId, nodeType)
  const locked = useCanvasSubmissionState(state => isCanvasSubmissionLocked(submissionKey, state))
  // 只为操作区或失败卡片计算素材门禁，避免普通未选中节点每次图变化都扫描所有引用。
  let materialReason: string | undefined
  if (active && !viewOnly && nodeType !== 'audio') {
    const currentNode = nodes.find(node => node.id === nodeId)
    const model = response?.data.models.find(item => item.id === readCanvasNodeModel(currentNode?.data) && item.node_type === nodeType)
    materialReason = getModelSelectionReason(model, resolveCanvasCapability(currentNode?.data.inputs as { capability?: string } | undefined), countCanvasRequestMaterials(nodeId, nodes, edges), 'node')
  }
  const runDisabledReason = viewOnly ? '只读模式不可操作' : nodeType === 'audio' ? '节点发送协议待接入'
    : catalogStatus !== 'ready' ? '模型目录尚未就绪' : materialReason
  const hasJob = Boolean(currentCanvasJobId(nodeId))
  const retryDisabledReason = viewOnly ? '只读模式不可操作' : nodeType === 'audio' ? '节点发送协议待接入'
    : !hasJob ? '当前节点没有任务 ID，请通过下方发送重新提交' : undefined
  const isRunning = auditing || submitting || locked || status === 'submitting' || status === 'running' || status === 'queued'

  // 发送和 Enter 提交前重读目录、素材和只读状态；同一帧连点也不能重复发送。
  const handleRun = async () => {
    if (!active || submittingRef.current || isRunning || runDisabledReason) return
    const latest = useRFStore.getState()
    const ui = useUIStore.getState()
    const catalog = useCanvasModelCatalogStore.getState()
    const current = latest.nodes.find(item => item.id === nodeId)
    if (!current || ui.viewOnly || ui.currentProject?.id !== projectId || ui.currentFlow.id !== flowId) return
    if (!current.data.generationError && (current.data.status === 'queued' || current.data.status === 'running')) return
    const selected = catalog.response?.data.models.find(item => item.id === readCanvasNodeModel(current.data) && item.node_type === nodeType)
    if (catalog.status !== 'ready' || getModelSelectionReason(selected, resolveCanvasCapability(current.data.inputs as { capability?: string } | undefined), countCanvasRequestMaterials(nodeId, latest.nodes, latest.edges), 'node')) return
    submittingRef.current = true
    setSubmitting(true)
    setSubmitError(null)
    try { await onRun() }
    catch (error) { setSubmitError(generationErrorDetail(error, 'submit')) }
    finally { submittingRef.current = false; setSubmitting(false) }
  }

  // 重试与发送共用本地锁，不使用新输入门禁；当前 Job 的参数校验和去重交由重试接口。
  const handleRetry = async () => {
    if (!active || submittingRef.current || isRunning || retryDisabledReason || nodeType === 'audio') return
    const ui = useUIStore.getState()
    if (ui.viewOnly || ui.currentProject?.id !== projectId || ui.currentFlow.id !== flowId) return
    submittingRef.current = true
    setSubmitting(true)
    setSubmitError(null)
    try { await retryCanvasJob(nodeType, nodeId) }
    catch (error) { setSubmitError(generationErrorDetail(error, 'retry')) }
    finally { submittingRef.current = false; setSubmitting(false) }
  }

  return { handleRun, handleRetry, isRunning, submitting, auditing, submitError, runDisabledReason, retryDisabledReason, hasJob }
}

export type TaskNodeSubmission = ReturnType<typeof useTaskNodeSubmission>
