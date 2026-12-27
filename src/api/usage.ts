// 用量统计协议与同源请求：筛选项、分页明细和后端 CSV 导出。
import { request, requestEnvelope } from '@/api/client'

export type UsageTimeQuery = { start_time?: string; end_time?: string }
export type UsageQuery = UsageTimeQuery & { source_biz_type?: string; model_code?: string[] }
export type UsagePageQuery = UsageQuery & { page_no: number; page_size: number }
export type UsageModel = { model_code: string; model_name: string }
export type UsageFilters = {
  models: UsageModel[]
  task_types: { value: string; label: string }[]
  models_by_task_type: Record<string, UsageModel[]>
}
export type UsageItem = {
  id: string
  occurred_at: string
  source_biz_id: string | null
  source_biz_type: string | null
  model_code: string | null
  model_name: string | null
  points: number
  status: string
  source_biz_type_label: string | null
  project_name: string | null
}
export type UsagePageData = {
  total: number
  page_no: number
  page_size: number
  total_pages: number
  items: UsageItem[]
}
// 用户已确认成功 data 和模型分组始终返回；不按 OpenAPI 的宽松声明补造数据。
type UsageResponse<T> = { code: number; msg: string; data: T }

// 获取当前租户不限时间的任务与模型分组，使选项不随日期条件变化。
export async function getUsageFilters(signal: AbortSignal): Promise<UsageFilters> {
  const response = await requestEnvelope<UsageResponse<UsageFilters>>({
    baseURL: '', url: '/pub-api/v1/usage/design/consumptions/filters', method: 'GET', signal,
  })
  return response.data
}

// 读取指定明细页；模型数组序列化为重复 model_code 参数，匹配任一所选模型。
export async function getUsageConsumptions(params: UsagePageQuery, signal: AbortSignal): Promise<UsagePageData> {
  const response = await requestEnvelope<UsageResponse<UsagePageData>>({
    baseURL: '', url: '/pub-api/v1/usage/design/consumptions', method: 'GET', params, paramsSerializer: { indexes: null }, signal,
  })
  return response.data
}

// 下载后端 CSV；沿用明细的重复模型参数格式，显式选字段以排除分页参数。
export function exportUsageConsumptions(query: UsageQuery, timezone: string, signal: AbortSignal): Promise<Blob> {
  return request<Blob>({
    baseURL: '', url: '/pub-api/v1/usage/design/consumptions/export', method: 'GET',
    params: { start_time: query.start_time, end_time: query.end_time, source_biz_type: query.source_biz_type, model_code: query.model_code, timezone },
    paramsSerializer: { indexes: null }, responseType: 'blob', signal,
  })
}
