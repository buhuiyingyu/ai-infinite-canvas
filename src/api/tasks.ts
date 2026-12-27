// 提供公共任务提交与结果查询接口。
import { API_BASE, getClientPageTraceHeaders, requestJson } from '@/api/client'

// 公共任务提交和结果查询共用的任务种类。
export type TaskKind =
  | 'chat'
  | 'prompt_refine'
  | 'text_to_image'
  | 'image_to_prompt'
  | 'image_to_video'
  | 'text_to_video'
  | 'image_edit'

export type TaskStatus = 'queued' | 'running' | 'succeeded' | 'failed'

export type TaskAssetDto = {
  type: 'image' | 'video'
  url: string
  thumbnailUrl?: string | null
  assetId?: string | null
  assetRefId?: string | null
  assetName?: string | null
}

export type TaskResultDto = {
  id: string
  kind: TaskKind
  status: TaskStatus
  assets: TaskAssetDto[]
  raw: any
  // muse_canvas（BFF）：超时为 status=failed + errorCode=timeout。
  errorCode?: string | null
}

export type TaskRequestDto = {
  kind: TaskKind
  prompt: string
  width?: number
  height?: number
  steps?: number
  extras?: Record<string, any>
}

// 公共任务只提交任务输入；客户端 Bearer 由共用拦截器设置。
export type PublicRunTaskRequestDto = {
  request: TaskRequestDto
}

export type PublicRunTaskResponseDto = {
  result: TaskResultDto
}

export type PublicFetchTaskResultRequestDto = {
  vendor?: string
  taskId: string
  taskKind?: TaskKind
  prompt?: string | null
}

export type PublicFetchTaskResultResponseDto = {
  vendor?: string
  result: TaskResultDto
}

// 提交公共任务的原始请求；请求身份和 HTTP 错误由公共层处理。
export function runPublicTask(payload: PublicRunTaskRequestDto): Promise<PublicRunTaskResponseDto> {
  return requestJson<PublicRunTaskResponseDto>(`${API_BASE}/public/tasks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...getClientPageTraceHeaders() },
    body: JSON.stringify(payload),
  }, '提交任务失败', 'task-submit')
}

// 查询普通画布任务结果，保留原路径与任务错误诊断。
export async function fetchPublicTaskResult(
  payload: PublicFetchTaskResultRequestDto,
): Promise<PublicFetchTaskResultResponseDto> {
  return requestJson<PublicFetchTaskResultResponseDto>(`${API_BASE}/public/tasks/result`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...getClientPageTraceHeaders() },
    body: JSON.stringify(payload),
  }, '查询任务结果失败', 'task-result')
}
