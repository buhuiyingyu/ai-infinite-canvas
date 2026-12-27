// 封装画布单任务生成、任务重试与 Job 查询，各入口独立遵循对应请求协议。
import { requestEnvelope } from './client'
import type { CanvasContent } from '@/page/canvaspage/canvasContent'
import type { CanvasNodeConnections } from '@/page/canvaspage/canvasConnections'
import type { GraphNode } from '@/page/canvaspage/graphDocument'
import type { SkillRef } from './skillRef'
import type { MuseRef } from './museChatProtocol'
import type { CanvasModelParameterValue } from './canvasModels'

export type CanvasGenerationKind = 'text' | 'image' | 'video'
// 画布保留单个来源节点 id，正文定位与会话共用二维范围；未在正文引用时省略 range。
export type CanvasMediaInput = { type: string; id: string; name: string; range?: MuseRef['range'] }
export type CanvasJobState = 'queued' | 'generating' | 'success' | 'failed' | 'cancelled'
export type CanvasJobError = { code: string; message: string; retryable: boolean; keys?: string[] | null }
// 参数集合由当前模型／模式目录决定，仅音频使用 enable_audio，扩展键保留原始 JSON 值。
export type CanvasGenerationParameters = Record<string, CanvasModelParameterValue>
export type CanvasGenerationNode = {
  id: string
  version: number
  node_type: 'task'
  kind: CanvasGenerationKind
  source: 'generate'
  name: string
  group_id: string | null
  status: { state: 'idle' | 'failed' | 'cancelled' | 'success'; job_id: string | null; error: GraphNode['status']['error'] }
  connections: CanvasNodeConnections
  inputs: {
    prompt: string
    model: { id: string; version?: string }
    parameters?: CanvasGenerationParameters
    media_inputs: CanvasMediaInput[]
    skill_refs: SkillRef[]
    capability?: string
  }
  content: CanvasContent
}
export type CanvasJobResultNode = {
  [key: string]: unknown
  id: string
  kind: string
  node_type: GraphNode['node_type']
  version?: number
  source?: string
  name?: string
  group_id?: string | null
  position: { x: null; y: null }
  size: { width: null; height: null }
  status?: { state: CanvasJobState; job_id: string; error: CanvasJobError | null }
  connections?: CanvasNodeConnections
  inputs?: GraphNode['inputs']
  content?: CanvasContent
}
export type CanvasJobItem = {
  flow_id: string
  job_id: string
  node_id: string
  kind: string
  state: CanvasJobState
  // jobs/query 的生成进度为 0～100 的百分数，复用此结构的重试成功回执不依赖它。
  progress?: number
  error: CanvasJobError | null
  result_graph: { nodes: CanvasJobResultNode[] }
  created_at: string
  updated_at: string
}

// 重试只有 success 返回完整查询项，其他状态不能当成节点卡片消费。
export type CanvasJobRetryResult = (CanvasJobItem & { state: 'success' })
  | { job_id: string; state: Exclude<CanvasJobState, 'success'> }

// 只提交当前任务 ID 和所属节点 ID，原始输入和重试去重由服务端处理。
export async function retryCanvasGeneration(jobId: string, nodeId: string): Promise<CanvasJobRetryResult> {
  const response = await requestEnvelope<{ code: number; message: string; data: CanvasJobRetryResult }>({
    baseURL: '', url: '/imagestudio/imgapi/v1/canvas/jobs/retry', method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Caller': 'front' }, data: { job_id: jobId, node_id: nodeId },
  })
  return response.data
}

// 使用同一幂等键提交一份冻结的 front 节点请求；受理只读取真实 job_id。
// 外层能力原样序列化；视频读取节点的可选模式值，缺省时不在请求层补默认动作。
export async function submitCanvasGeneration(input: {
  kind: CanvasGenerationKind
  projectId: string
  flowId: string
  capabilityKey: CanvasGenerationNode['inputs']['capability']
  node: CanvasGenerationNode
  idempotencyKey: string
}): Promise<string> {
  const response = await requestEnvelope<{ code: number; message: string; data: { job_id: string } }>({
    baseURL: '', url: `/imagestudio/imgapi/v1/canvas/generate/${input.kind}`, method: 'POST',
    headers: { 'Idempotency-Key': input.idempotencyKey, 'X-Caller': 'front' },
    data: { context: { project_id: input.projectId, flow_id: input.flowId }, capability_key: input.capabilityKey, graph: { nodes: [input.node] } },
  })
  if (typeof response.data?.job_id !== 'string' || !response.data.job_id.trim()) throw new Error('生成回执缺少 job_id')
  return response.data.job_id
}

// 按 flow 和 Job ID 查询当前接口结果，状态及完整卡片直接交给画布协调器。
export async function queryCanvasJobs(flowId: string, jobIds: string[], signal?: AbortSignal): Promise<{
  items: CanvasJobItem[]
  not_found: Array<{ flow_id: string; job_id: string }>
}> {
  const response = await requestEnvelope<{ code: number; message: string; data: { items: CanvasJobItem[]; not_found: Array<{ flow_id: string; job_id: string }> } }>({
    baseURL: '', url: '/imagestudio/imgapi/v1/canvas/jobs/query', method: 'POST',
    headers: { 'X-Caller': 'front' }, data: { flow_id: flowId, job_ids: jobIds }, signal,
  })
  return response.data
}
