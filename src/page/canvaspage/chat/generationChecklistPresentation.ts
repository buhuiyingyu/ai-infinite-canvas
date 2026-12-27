// 生成清单的只读展示计算：目录参数、当前画布节点状态和聊天回执。
import type { Node } from '@xyflow/react'
import type { CanvasModel } from '@/api/canvasModels'
import type { MuseChecklistItem, MuseChecklistOutput, MuseGenerationChecklist, MuseMediaPart } from '@/api/museChatProtocol'
import type { CanvasJobRecord } from '@/stores/canvasJobStore'
import type { GraphNode } from '../graphDocument'
import type { CanvasContent } from '../canvasContent'
import { equalCanvasParameterValue, getCanvasModelSettings } from '@/lib/models/canvasModelCatalog'
import { checklistNodeJobId } from './chatChecklistState'

export type ChecklistItemResult = {
  status?: MuseMediaPart['status'] | MuseChecklistOutput['status']
  jobId?: string
  text: string
  previewUrl?: string
  placed: boolean
}
const terminalStatuses = new Set(['succeeded', 'failed', 'cancelled'])

// 按清单项返回的模式键读取聊天可见的模式名称和参数，历史任务不借用输入区的当前选择。
export function checklistParameterSummary(item: MuseChecklistItem, model: CanvasModel | undefined): { modeName?: string; text: string; audio: boolean } {
  const capability = item.capability ? model?.capabilities?.[item.capability] : undefined
  const visible = capability?.show_in_chat === true
  if (item.node_type === 'video' && !visible) return { text: '', audio: false }
  const params = getCanvasModelSettings(model, item.capability ?? '')?.params ?? []
  const labels = params.flatMap(parameter => {
    const value = item.params[parameter.key]
    if (parameter.key === 'enable_audio' || (parameter.key === 'duration_seconds' && value === -1)) return []
    const option = parameter.options.find(option => equalCanvasParameterValue(option.value, value))
    return option ? [parameter.key === 'duration_seconds' && typeof option.name === 'number' ? `${option.name}s` : String(option.name)] : []
  })
  return {
    modeName: visible ? capability.name : undefined,
    text: labels.join(' · '),
    audio: params.some(parameter => parameter.key === 'enable_audio') && item.params.enable_audio === true,
  }
}

// 只认同一正式节点和媒体类型。重试先更新运行态，旧图中的结果与错误不能归给新任务。
function checklistNodeStatus(item: MuseChecklistItem, node: Node | undefined): {
  status: MuseMediaPart['status']; jobId?: string; error?: string
} | undefined {
  if (!node || node.id !== item.node_id || node.data.kind !== item.node_type) return
  const graph = node.data.graphNode as GraphNode | undefined
  if (!graph || graph.id !== item.node_id || graph.kind !== item.node_type) return
  const jobId = checklistNodeJobId(node)
  const { state, error } = graph.status
  const sameJob = jobId === (graph.status.job_id ?? undefined)
  if (node.data.status === 'queued' && jobId) return { status: 'submitted', jobId }
  if (node.data.status === 'running') return { status: 'in_progress', jobId }
  if (node.data.status === 'canceled') return { status: 'cancelled', jobId }
  if (node.data.status === 'error' && (state === 'failed' || !sameJob)) {
    const message = typeof error === 'string' ? error : error?.message
    return { status: 'failed', jobId, error: sameJob ? message : undefined }
  }
  if (!sameJob) return
  if (state !== 'success' || node.data.status !== 'success') return
  // 进度达到 100% 或保留了旧预览都不能证明结果已落图。
  const content = node.data.content as CanvasContent | undefined
  const id = graph.content.selected_result_id
  if (id && graph.content.results.some(result => result.id === id && result.media_type === item.node_type)
    && content?.results.some(result => result.id === id && result.media_type === item.node_type)) return { status: 'succeeded', jobId }
}

// 当前节点优先于聊天原尝试，未执行时沿用清单回执与勾选文案。只派生展示值，不改写历史消息。
export function checklistItemResult(card: MuseGenerationChecklist, item: MuseChecklistItem, media: MuseMediaPart[], node?: Node,
  terminalJobs?: ReadonlyMap<string, CanvasJobRecord>, canvasJobId?: string): ChecklistItemResult {
  const output = card.outputs?.filter(output => output.task_item_id === item.task_item_id && output.node_id === item.node_id).at(-1)
  const candidates = media.filter(part => part.checklist_id === card.checklist_id && part.version === card.version
    && part.task_item_id === item.task_item_id && part.node_id === item.node_id)
  const latest = output ? candidates.filter(part => part.attempt_id === output.attempt_id && part.job_id === output.job_id).at(-1) : candidates.at(-1)
  const matches = latest ? candidates.filter(part => part.attempt_id === latest.attempt_id && part.job_id === latest.job_id) : []
  const job = matches.find(part => terminalStatuses.has(part.status)) ?? latest
  const canvas = checklistNodeStatus(item, node)
  const jobId = canvas ? canvas.jobId : job?.job_id ?? output?.job_id ?? canvasJobId
  const independent = Boolean(canvasJobId && jobId === canvasJobId)
  const selected = card.selected_item_ids.includes(item.task_item_id)
  let status = canvas?.status ?? job?.status ?? output?.status ?? (independent ? 'submitted' : undefined)
  let error = canvas ? canvas.error : job?.error_message || output?.error_message
  const canQuery = canvas || (!card.read_only && (independent || (selected && card.status === 'confirmed')))
  if (canQuery && item.node_id && jobId && (status === 'submitted' || status === 'in_progress')) {
    // 只用当前任务的查询终态补全排队与生成中。普通画布任务的记录可能不带固定节点 ID。
    const record = terminalJobs?.get(jobId)
    const matchesNode = record?.nodeId === item.node_id || ((canvas || independent) && !record?.nodeId)
    if (!canvas && (output?.status === 'failed' || output?.status === 'cancelled')) {
      status = output.status
    } else if (matchesNode && record?.kind === item.node_type
      && (record.state === 'success' || record.state === 'failed' || record.state === 'cancelled')) {
      status = record.state === 'success' ? 'succeeded' : record.state
      error = record.error
    }
  }
  const placed = status === 'succeeded' && canvas?.status === 'succeeded'
  const text = status === 'succeeded' ? placed ? '已放到画布' : '已生成'
    : status === 'failed' ? `生成失败${error ? '：' + error : ''}`
    : status === 'cancelled' ? '已取消'
    : status === 'in_progress' ? '生成中'
    : status === 'submitted' ? '已受理，等待生成'
    : status === 'unknown' ? '正在核实受理结果'
    : card.status === 'confirmed' ? selected ? '等待受理' : '未选择'
    : card.status === 'cancelled' ? '已取消' : ''
  const previewUrl = status === 'succeeded' && job?.status === 'succeeded' && job.job_id === jobId
    ? job.result?.thumbnail_url || (item.node_type === 'image' ? job.result?.url ?? undefined : undefined) : undefined
  return { status, jobId, text, placed, previewUrl }
}

// 每项只计一次。未勾选项出现实际执行状态后参与统计，空白节点继续按原选择处理。
export function checklistHeading(card: MuseGenerationChecklist, waiting: boolean, results: ChecklistItemResult[], unconfirmed = false,
  canvasJobs: ReadonlyMap<string, string> = new Map()): { title: string; summary: string } {
  const selectedResults = results.filter((result, index) => {
    if (result.status !== undefined) return true
    const id = card.items[index].task_item_id
    if (card.status === 'cancelled' && canvasJobs.size) return canvasJobs.has(id)
    return canvasJobs.has(id) || card.selected_item_ids.includes(id)
  })
  const succeeded = selectedResults.filter(item => item.status === 'succeeded').length
  const failed = selectedResults.filter(item => item.status === 'failed').length
  const total = selectedResults.length
  if (waiting || unconfirmed) {
    const kind = card.items.length && card.items.every(item => item.node_type === 'image') ? '图片'
      : card.items.length && card.items.every(item => item.node_type === 'video') ? '视频' : ''
    if (unconfirmed) return { title: `${kind}生成任务`, summary: '未确认' }
    return { title: `确认${kind}生成任务`, summary: canvasJobs.size ? `${card.items.length - canvasJobs.size} 项待确认` : '点击任务，在画布上修改' }
  }
  if (card.status === 'cancelled' && !canvasJobs.size) return { title: '已取消生成清单', summary: total ? `成功 ${succeeded} / ${total} 项` : '' }
  if (card.read_only) return { title: '历史生成清单', summary: total ? `成功 ${succeeded} / ${total} 项` : '' }
  return {
    title: failed ? `有 ${failed} 项生成失败` : total && succeeded === total ? '生成完成' : '生成任务',
    summary: total ? `成功 ${succeeded} / ${total} 项` : '',
  }
}
