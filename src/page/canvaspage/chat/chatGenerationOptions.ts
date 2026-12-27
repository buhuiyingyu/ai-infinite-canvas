// 将模型目录选择转换为 Muse model/params；视频能力仅写入 params.capability。
import type { CanvasModel, CanvasModelParameterValue } from '@/api/canvasModels'
import { getCanvasModelSettings } from '@/lib/models/canvasModelCatalog'
import type { MuseGenerationOptions, MuseMode } from '@/api/types'

// 只投影当前模型层级声明的参数键；值保持接口原始类型，不在发送时补默认值。
export function buildChatGenerationOptions(mode: MuseMode, model: CanvasModel | undefined, capabilityKey: string, values: Record<string, CanvasModelParameterValue>, modelId = model?.id ?? ''): MuseGenerationOptions {
  if (mode === 'agent') return {}
  const settings = getCanvasModelSettings(model, capabilityKey)
  const params = Object.fromEntries((settings?.params ?? []).flatMap(parameter =>
    Object.prototype.hasOwnProperty.call(values, parameter.key) ? [[parameter.key, values[parameter.key]]] : []))
  return { [mode]: { model: modelId, params: { ...params, ...(mode === 'video' && settings && capabilityKey ? { capability: capabilityKey } : {}) } } }
}
