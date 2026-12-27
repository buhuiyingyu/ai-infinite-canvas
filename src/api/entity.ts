// 定义主体管理和 AI 参考图接口的请求及原始响应字段。
import { requestEnvelope } from '@/api/client'

export type EntityType = 'character' | 'prop' | 'scene'
export type EntityScope = 'personal' | 'system'

export type EntityAssetRef = {
  asset_id: string
  url: string
  http_url?: string | null
  thumbnail_url?: string | null
  thumbnail_http_url?: string | null
  width: number
  height: number
}

export type EntityView = EntityAssetRef & {
  aspect_ratio?: string | null
  view_role?: string
  sort_order?: number
  isAssetRegistered?: boolean
}

export type EntityItem = {
  entity_id: string
  entity_type: EntityType
  name: string
  description?: string | null
  prompt?: string | null
  main_view: EntityView
  main_status: string
  multi_views?: EntityView[]
  multi_views_status: string
  source: string
  source_session_id?: string | null
  tags?: string[]
  attributes?: Record<string, unknown>
  created_at: string
  updated_at: string
  state?: 'none' | 'selected' | 'locked' | null
  collected?: boolean
}

export type EntityPageRequest = {
  // 省略时由后端查询全部来源，传值时仅查询对应的个人或公共主体。
  scope?: EntityScope
  entity_type?: EntityType | null
  query?: string | null
  cursor?: string | null
  // 每页条数为 1～100 的整数，省略时服务端默认 20。
  size?: number
}

// 列表数据严格使用新协议；详情的多视图等字段不属于列表响应。
export type EntityPageItem = {
  entity_id: string
  scope: EntityScope
  entity_type: EntityType
  name: string
  description?: string | null
  prompt?: string | null
  main_view: {
    asset_id: string
    url: string
    thumbnail_url?: string | null
    http_url?: string | null
    thumbnail_http_url?: string | null
    width: number
    height: number
    aspect_ratio?: string | null
    view_role: string
    sort_order: number
  }
  main_status: string
  multi_views_status: string
  source: string
  source_session_id?: string | null
  attributes?: Record<string, unknown>
  tags?: string[]
  created_at: string
  updated_at: string
}

export type EntityPageResponse = {
  items?: EntityPageItem[]
  next_cursor?: string | null
  has_more: boolean
  total: number
}

export type EntityCreateRequest = {
  entity_type: EntityType
  name: string
  description?: string | null
  prompt?: string | null
  main_view: EntityAssetRef
  multi_views: EntityAssetRef[]
  source?: 'upload' | 'canvas'
  source_session_id?: string | null
}

export type EntityUpdateRequest = {
  entity_id: string
  entity_type?: EntityType | null
  name?: string | null
  description?: string | null
  prompt?: string | null
  main_view?: EntityAssetRef | null
  multi_views?: EntityAssetRef[] | null
}

export type EntityCreateResponse = {
  entity_id: string
  created_at: string
  updated_at: string
}

export type EntityCollectState = {
  entity_id: string
  collected: boolean
}

export type EntityResponse<T> = { code: number; message: string; data: T | null }

export type EntityGeneratedMultiView = Partial<EntityAssetRef> & {
  asset_detail?: Partial<EntityAssetRef>
}

export type EntityImageReasonResponse = {
  url: string
  prompt: string
  description: string
  logic_type: EntityType
}

export type EntityApiResponse<T> = { code: number; msg?: string; message?: string; data?: T | null }
export type EntityReasonRequest = {
  session_id?: string | null
  main_view: { url: string; http_url?: string | null }
  meta: { client_ts: number }
}
export type EntityReferencesRequest = {
  session_id?: string | null
  main_view: { url: string; http_url?: string | null; logic_type: EntityType }
  reference_view: Array<{ url: string; http_url?: string | null }>
  meta: { client_ts: number }
}

// 以统一的新协议查询主体分页，不携带会话或画布选择参数。
export function getEntityPage(data: EntityPageRequest, signal?: AbortSignal): Promise<EntityResponse<EntityPageResponse>> {
  return requestEnvelope({ baseURL: '', url: '/asset/v1/entity/canvas/page', method: 'POST', data, signal })
}

// 按主体 ID 读取完整详情并保留源接口响应。
export function getEntityDetail(entityId: string, signal?: AbortSignal): Promise<EntityResponse<EntityItem>> {
  return requestEnvelope({ baseURL: '', url: `/asset/v1/entity/${encodeURIComponent(entityId)}`, method: 'GET', signal })
}

// 创建个人主体并返回服务端原始响应。
export function createEntity(data: EntityCreateRequest): Promise<EntityResponse<EntityCreateResponse>> {
  return requestEnvelope({ baseURL: '', url: '/asset/v1/entity/create', method: 'POST', data })
}

// 更新已有个人主体并返回服务端原始响应。
export function updateEntity(data: EntityUpdateRequest): Promise<EntityResponse<null>> {
  return requestEnvelope({ baseURL: '', url: '/asset/v1/entity/update', method: 'PUT', data })
}

// 软删个人主体，返回操作后的主体库收藏状态。
export function deleteEntity(entityId: string): Promise<EntityResponse<EntityCollectState>> {
  return requestEnvelope({ baseURL: '', url: `/asset/v1/entity/${encodeURIComponent(entityId)}`, method: 'DELETE' })
}

// 通过主图请求主体描述、提示词与分类。
export function reasonEntityImage(data: EntityReasonRequest): Promise<EntityApiResponse<EntityImageReasonResponse>> {
  return requestEnvelope({ baseURL: '', url: '/imagestudio/imgapi/v1/canvas/entity/image/reason', method: 'POST', data })
}

// 根据主图和上传参考图请求衍生视图。
export function createEntityReferences(data: EntityReferencesRequest): Promise<EntityApiResponse<{ multi_view: EntityGeneratedMultiView }>> {
  return requestEnvelope({ baseURL: '', url: '/imagestudio/imgapi/v1/canvas/entity/reference/create', method: 'POST', data })
}
