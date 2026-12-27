// 定义真实画布模型选项及节点模型类别，不维护本地模型列表或默认模型。
import type { CanvasModel } from '@/api/canvasModels'

export interface ModelOption {
  value: string
  label: string
  model?: CanvasModel
}

export type NodeKind =
  | 'text'
  | 'image'
  | 'video'
  | 'audio'

/** 图片编辑属于模型类别，不属于画布节点类型。 */
export type ModelKind = NodeKind | 'imageEdit'
