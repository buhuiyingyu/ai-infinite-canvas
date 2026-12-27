// 定义画布配置与空白节点模板的真实接口结构，供画布运行态解析使用。
import { request } from './client'
import type { CanvasModel, CanvasModelNodeType, CanvasModelParameterValue } from './canvasModels'
import type { SkillRef } from './skillRef'
import type { CanvasMediaInput } from './canvasGeneration'

export type CanvasAction = {
  id: string
  label: string
  scope: 'node' | 'group'
  placement: 'action' | 'try'
  type: 'action'
  activeLabel?: string
  icon?: string
}

export type CanvasToolbarItem = { action: string; label: string; divider_before?: boolean }
export type CanvasTrySlot = { upstream: 'none' | CanvasModelNodeType | 'entity'; actions: string[] }
export type CanvasNodeTypeConfig = {
  id: CanvasModelNodeType | 'entity'
  canvas_available: boolean
  name: string
  description: string
  icon: string
  default_capability: string | null
  default_model: CanvasModel | null
  model_list: string[]
  elements?: Array<{ key: string; media: CanvasModelNodeType; material: boolean; required: boolean; role?: string }>
  slots: { try: CanvasTrySlot[]; toolbar: CanvasToolbarItem[] }
}
export type CanvasCapability = {
  id: string
  name: string
  node_type: CanvasModelNodeType
  icon?: string
  selector: 'manual' | 'auto' | 'action'
  default_model: CanvasModel | null
  model_list: string[]
  placeholder?: string
  materials: Record<string, { roles?: string[]; min?: number; max?: number | null; [key: string]: unknown }>
  require_any_material?: boolean
  disabled_tips?: Record<string, string>
  output?: { node_type?: string; max_count?: number; [key: string]: unknown }
}
export type CanvasConfigData = {
  estimate_parameter_keys: { config: string[]; calculate: string[]; other: string[] }
  version: string
  generated_at: string
  node_types: CanvasNodeTypeConfig[]
  selection_slots: Record<'nodes' | 'groups' | 'single_group', CanvasToolbarItem[]>
  connection_rules: Array<{ source: CanvasModelNodeType | 'entity'; target: CanvasModelNodeType | 'entity'; allowed: boolean }>
  capabilities: CanvasCapability[]
  actions: CanvasAction[]
}

export type CanvasTemplateNode = {
  id: string
  version: number
  node_type: 'task' | 'group'
  kind: CanvasModelNodeType | 'entity' | 'group'
  source?: 'generate' | 'upload' | 'archives' | 'entity'
  name: string
  group_id: string | null
  position: { x: number | null; y: number | null }
  size: { width: number | null; height: number | null }
  status: { state: string; job_id: string | null; error: string | null }
  connections: import('@/page/canvaspage/canvasConnections').CanvasNodeConnections
  inputs: {
    prompt?: string
    skill_refs?: SkillRef[]
    model?: { id: string; version: string }
    capability?: string
    parameters?: Record<string, CanvasModelParameterValue | null>
    // 模板可带空槽占位，创建时整体清空；实际引用由编辑器写入二维范围。
    media_inputs?: Array<CanvasMediaInput | (Omit<CanvasMediaInput, 'range'> & { range: null })>
  }
  content: import('@/page/canvaspage/canvasContent').CanvasContent
}
export type CanvasGroupTemplate = Pick<CanvasTemplateNode, 'id' | 'version' | 'kind' | 'node_type' | 'name' | 'position' | 'size'> & { source: string }
export type CanvasNodeTemplatesData = {
  templates: Record<CanvasModelNodeType | 'entity', {
    nodes: CanvasTemplateNode[]
  }> & { group: { group_data: CanvasGroupTemplate; nodes: CanvasTemplateNode[] } }
}

type Envelope<T> = { code: number; message: string; data: T }

// 从服务端读取节点、能力、动作和连线的完整配置快照。
export function getCanvasConfig(): Promise<Envelope<CanvasConfigData>> {
  return request<Envelope<CanvasConfigData>>({ baseURL: '', url: '/imagestudio/imgapi/v1/canvas/config', method: 'GET' })
}

// 读取节点模板包，组壳从 group_data 读取。
export function getCanvasNodeTemplates(): Promise<Envelope<CanvasNodeTemplatesData>> {
  return request<Envelope<CanvasNodeTemplatesData>>({ baseURL: '', url: '/imagestudio/imgapi/v1/canvas/config/node-templates', method: 'GET' })
}
