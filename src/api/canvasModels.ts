// 定义画布模型目录接口及其原始响应字段，供会话区和任务节点共用。
import { request } from './client'

export type CanvasModelNodeType = 'text' | 'image' | 'video' | 'audio'
export type CanvasModelParameterValue = string | number | boolean | null | CanvasModelParameterValue[] | { [key: string]: CanvasModelParameterValue }

// 名称仅用于展示；状态及请求始终保存 value 的原始 JSON 类型。
export type CanvasModelParameterOption = {
  name: string | number | boolean
  value: CanvasModelParameterValue
}

export type CanvasModelParameter = {
  key: string
  name: string
  options: CanvasModelParameterOption[]
  default: CanvasModelParameterValue
  fixed?: CanvasModelParameterValue
}

export type CanvasModelCapability = {
  name: string
  show_in_chat?: boolean
  params?: CanvasModelParameter[] | null
  materials: Record<string, { min: number; max?: number | null }>
}

export type CanvasModel = {
  id: string
  name: string
  description: string
  // 选择器和生成清单共用目录图标，亮点仅用于选择器。配置默认模型不依赖这些展示字段。
  icon?: string
  highlights?: string
  node_type: CanvasModelNodeType
  tag?: string
  require_face_audit?: boolean
  requireFaceAudit?: boolean
  capabilities?: Record<string, CanvasModelCapability>
  params?: CanvasModelParameter[] | null
  materials?: CanvasModelCapability['materials']
}

export type CanvasModelsResponse = {
  code: number
  message: string
  data: {
    version: string
    generated_at: string
    models: CanvasModel[]
  }
}

// 请求完整模型目录；保留原始响应供状态管理使用全部模型数据。
export function getCanvasModels(signal?: AbortSignal): Promise<CanvasModelsResponse> {
  return request<CanvasModelsResponse>({
    baseURL: '',
    url: '/imagestudio/imgapi/v1/canvas/config/models',
    method: 'GET',
    signal,
  })
}
