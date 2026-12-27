// 定义服务端资产列表、文档写入与视频读取接口，媒体上传统一归属 mediaUpload。
import { request, requestEnvelope } from '@/api/client'

export type AssetPageRequest = {
  sessionId?: string | null
  fileType?: Array<'IMAGE' | 'VIDEO' | 'AUDIO'> | null
  sourceType?: string[] | null
  startTime?: string | null
  endTime?: string | null
  /** 按创建时间排序，默认 desc；时间相同时由服务端按 Mongo 主键同向排序。 */
  sortOrder?: 'asc' | 'desc'
  offset?: string | null
  size?: number | null
}

export type AssetMediaDetail = {
  storageProvider: string
  bucketName: string
  filePath: string
  publicUrl?: string | null
  thumbnailUrl?: string | null
  width?: number | null
  height?: number | null
  duration?: number | null
  fileSize?: number | null
  contentType?: string | null
  metaData?: Record<string, unknown> | null
}

export type AssetPageItem = {
  assetId?: string | null
  sessionId?: string | null
  traceId?: string | null
  sourceSystem?: string | null
  sourceType?: string | null
  fileType?: string | null
  viewRole?: string
  parentAssetIds?: string[] | null
  isAssetRegistered?: boolean
  mediaDetail: AssetMediaDetail
  createdAt: string
  updatedAt: string
}

export type AssetPageResponse = {
  code: number
  message?: string
  data: { items?: AssetPageItem[]; nextOffset?: string | null } | null
}

// 查询资产服务原始分页结果；由公共请求拦截器设置当前 pathname 菜单头，调用方不传时区及 UTC 字段。
export function getAssetPage(data: AssetPageRequest, signal?: AbortSignal): Promise<AssetPageResponse> {
  return requestEnvelope({ baseURL: '', url: '/asset/v1/page', method: 'POST', data, signal })
}

// 按真实资产标识批量从创作档案列表移除；沿用公共业务码检查与身份请求头。
export function batchHideAssets(assetIdList: string[]): Promise<{ code: number; message?: string; data?: unknown }> {
  return requestEnvelope({ baseURL: '', url: '/asset/v1/assets/batch-hide', method: 'POST', data: { assetIdList } })
}

export function fetchProxiedVideoArrayBuffer(rawVideoUrl: string): Promise<ArrayBuffer> {
  return request<ArrayBuffer>({
    url: '/assets/proxy-video', params: { url: rawVideoUrl }, responseType: 'arraybuffer',
  })
}

// 用户级资产 API。
export type ServerAssetDto = {
  id: string
  name: string
  data: any
  createdAt: string
  updatedAt: string
  userId: string
  projectId?: string | null
}

// 保存组工作流资产仍使用独立的创建请求，返回服务端资产对象。
export async function createServerAsset(payload: { name: string; data: any; projectId?: string | null }): Promise<ServerAssetDto> {
  return request({ url: '/assets', method: 'POST', data: payload })
}
