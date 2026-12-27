// 从共享画布目录读取模型选项，并为现有任务接口提供模型标识。
import { useMemo } from 'react'
import type { CanvasModel, CanvasModelNodeType } from '@/api/canvasModels'
import { useCanvasModelCatalogStore } from '@/stores/canvasModelCatalogStore'
import type { ModelKind, ModelOption } from './models'

// 将节点及图片编辑类别映射到新目录的节点类型，不再读取供应商目录。
function getModelNodeType(kind?: ModelKind): CanvasModelNodeType {
  if (kind === 'image' || kind === 'imageEdit') return 'image'
  if (kind === 'video') return 'video'
  return kind === 'audio' ? 'audio' : 'text'
}

// 保留服务端模型 ID 和显示名称，不推断供应商或生成请求别名。
function toModelOptions(models: CanvasModel[], kind?: ModelKind): ModelOption[] {
  const nodeType = getModelNodeType(kind)
  return models.filter(model => model.node_type === nodeType)
    .map(model => ({ value: model.id, label: model.name, model }))
}

// 仅按新目录的真实模型 ID 匹配，未知标识交由调用方显示并处理。
export function findModelOptionByIdentifier(options: readonly ModelOption[], value: string | null | undefined): ModelOption | null {
  const identifier = String(value ?? '').trim()
  return options.find(option => option.value === identifier) ?? null
}

// 订阅页面已加载的公共目录，节点自身不再发请求或维护第二套缓存。
export function useModelOptions(kind?: ModelKind): ModelOption[] {
  const response = useCanvasModelCatalogStore(state => state.response)
  return useMemo(() => toModelOptions(response?.data.models ?? [], kind), [response, kind])
}
