// 定义 BytePlus 素材注册批次的创建与查询接口，保留服务端原始响应供节点生成流程判定。
import { request } from './client'

export type AssetRegistrationItem = {
  sourceUrl?: string
  source_url?: string
  status: 'SUCCESS' | 'PROCESSING' | 'FAILED'
  errorMsg?: string | null
  error_msg?: string | null
}

export type AssetRegistrationResponse = {
  code?: number
  msg?: string
  data?: {
    batchId?: string
    batch_id?: string
    allReady?: boolean
    all_ready?: boolean
    items?: AssetRegistrationItem[]
  }
}

// 使用素材的 gs:// 存储地址创建 GCS 注册批次，取消信号只作用于本次请求。
export function createAssetRegistrationBatch(items: string[], signal?: AbortSignal): Promise<AssetRegistrationResponse> {
  return request<AssetRegistrationResponse>({
    baseURL: '', url: '/asset/v1/byteplus/asset-registration-batches', method: 'POST',
    data: { storageProvider: 'GCS', items }, signal,
  })
}

// 查询指定批次的逐项结果；调用方负责按提交 URL 匹配状态。
export function getAssetRegistrationBatch(batchId: string, signal?: AbortSignal): Promise<AssetRegistrationResponse> {
  return request<AssetRegistrationResponse>({
    baseURL: '', url: `/asset/v1/byteplus/asset-registration-batches/${encodeURIComponent(batchId)}`,
    method: 'GET', signal,
  })
}
