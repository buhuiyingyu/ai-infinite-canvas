// 读取画布模型目录的模式、参数和默认值，供会话区和节点操作区共用。
import type { CanvasModel, CanvasModelCapability, CanvasModelParameterValue } from '@/api/canvasModels'

// 模式只取当前模型自身声明的 capabilities，根层参数不被包装成模式。
export function getCanvasModelCapabilities(model: CanvasModel | undefined): Record<string, CanvasModelCapability> {
  return model?.capabilities ?? {}
}

// 模型声明能力时按键读取；未声明能力时读取根层参数，素材限制可缺省。
export function getCanvasModelSettings(model: CanvasModel | undefined, key: string): Pick<CanvasModelCapability, 'params'> & Partial<Pick<CanvasModelCapability, 'materials'>> | undefined {
  if (!model) return undefined
  const capabilities = getCanvasModelCapabilities(model)
  if (Object.keys(capabilities).length > 0) return Object.prototype.hasOwnProperty.call(capabilities, key) ? capabilities[key] : undefined
  return model.params !== undefined || model.materials !== undefined
    ? { params: model.params, ...(model.materials !== undefined ? { materials: model.materials } : {}) } : undefined
}

// 控件使用稳定字符串定位原始选项；对象键排序避免 JSON 属性顺序影响相等判断。
export function canvasParameterOptionValue(value: unknown): string {
  if (value !== null && typeof value === 'object') {
    return JSON.stringify(value, (_key, item) => item && typeof item === 'object' && !Array.isArray(item)
      ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b))) : item)
  }
  return String(value)
}

// 参数值比较同时保留类型，避免数字、布尔值与同文案字符串混为一项。
export function equalCanvasParameterValue(left: unknown, right: unknown): boolean {
  return typeof left === typeof right && canvasParameterOptionValue(left) === canvasParameterOptionValue(right)
}

// 仅隐藏自动时长；adaptive 比例在所有入口展示，隐藏判断不改变节点状态或请求参数。
export function isHiddenCanvasParameterValue(key: string, value: unknown): boolean {
  return key === 'duration_seconds' && (value === -1 || value === '-1')
}

// 直接采用服务端固定值或默认参数，保留 JSON 原始类型，包括 null。
export function getCanvasParameterDefaults(capability: Pick<CanvasModelCapability, 'params'> | undefined): Record<string, CanvasModelParameterValue> {
  return Object.fromEntries((capability?.params ?? []).map((parameter) => [parameter.key, parameter.fixed !== undefined ? parameter.fixed : parameter.default]))
}
