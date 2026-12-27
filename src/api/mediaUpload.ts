// 定义异步媒体上传的原始接口、文件描述及存储结果，不转换业务数据。
import { requestEnvelope } from './client'

export type MediaUploadContext = {
  session_id?: string
  project_id?: string
  canvas_id?: string
  canvas_name?: string
  is_canva?: boolean
}

export type MediaUploadFileInput = {
  file_name: string
  file_type: 'image' | 'video' | 'audio'
  // 服务端非必填字段在公共上传请求中始终显式传值或 null，避免 JSON 丢弃 undefined。
  size: number | null
  width: number | null
  height: number | null
  duration_milliseconds: number | null
  duration_seconds: number | null
  resolution: string | null
  fps: number | null
}

export type AsyncMediaUploadRequest = MediaUploadContext & {
  source_system: 'MUSE'
  files: MediaUploadFileInput[]
}

// 两个上传接口共用顶层媒体字段；时长使用双单位新字段，result_data 仅保留原值。
export type MediaUploadAssetFields = {
  url?: string | null
  http_url?: string | null
  thumbnail_url?: string | null
  thumbnail_http_url?: string | null
  file_name?: string
  file_type?: string
  width?: number | null
  height?: number | null
  size?: number | null
  duration_milliseconds?: number | null
  duration_seconds?: number | null
  resolution?: string | null
  fps?: number | null
  result_data?: unknown
}

export type AsyncMediaUploadItem = MediaUploadAssetFields & {
  asset_id: string
  upload_url: string
  content_type: string
}

export type MediaUploadResultItem = MediaUploadAssetFields & {
  asset_id: string
  // 保留接口状态，不根据其枚举作前端分支。
  status?: number
  fail_reason?: string | null
}

export type MediaUploadEnvelope<T> = {
  code: number
  message?: string
  data?: { items?: T[] } | null
}

// 同一批文件共用根级上下文和固定来源 MUSE，申请回执 items 与 files 按位置一一对应。
export function requestMediaUpload(data: Omit<AsyncMediaUploadRequest, 'source_system'>, signal?: AbortSignal): Promise<MediaUploadEnvelope<AsyncMediaUploadItem>> {
  return requestEnvelope({ baseURL: '', url: '/imagestudio/imgapi/v1/image/async_upload', method: 'POST', data: { ...data, source_system: 'MUSE' }, signal })
}

// 经 imagestudio 网关 POST 查询顶层媒体结果，正文 asset_ids 为字符串列表，不解释 status 枚举。
export function getMediaUploadResults(assetIds: readonly string[], signal?: AbortSignal): Promise<MediaUploadEnvelope<MediaUploadResultItem>> {
  return requestEnvelope({ baseURL: '', url: '/imagestudio/imgapi/v1/image/upload_result', method: 'POST', data: { asset_ids: assetIds }, signal })
}
