// 共用素材计数、可用性判断、手动切换保留模式及素材变化补选，供首页、聊天与节点入口使用。
import type { CanvasModel, CanvasModelCapability } from '@/api/canvasModels'
import { getCanvasModelCapabilities, getCanvasModelSettings } from './canvasModelCatalog'

export type MaterialCounts = Record<'image' | 'video' | 'audio' | 'total', number>
export type ModelSelection = { modelId: string; capabilityKey: string }
export type ModelDisplay = 'chat' | 'node'

// 只比较接口声明的数量范围；缺省限制不附加约束，空对象不接受媒体。
export function getMaterialLimitReason(materials: CanvasModelCapability['materials'] | undefined, counts: MaterialCounts): string | undefined {
  if (!materials) return undefined
  const labels = { image: '图片', video: '视频', audio: '音频', total: '素材总数' }
  for (const key of ['image', 'video', 'audio', 'total'] as const) {
    const count = counts[key]
    const limit = materials[key]
    if (!limit) {
      if (key !== 'total' && count > 0) return `当前模式不接受${labels[key]}素材`
      continue
    }
    if (count < limit.min) return `${labels[key]}至少需要 ${limit.min} 个`
    if (limit.max != null && count > limit.max) return `${labels[key]}最多支持 ${limit.max} 个`
  }
}

// 素材限制中一个 Entity 按一张图片计入总数，不按其视图数展开；文本和 Skill 不计入。
export function countMediaKinds(kinds: Iterable<string>): MaterialCounts {
  const counts: MaterialCounts = { image: 0, video: 0, audio: 0, total: 0 }
  for (const kind of kinds) if (kind === 'image' || kind === 'entity' || kind === 'video' || kind === 'audio') {
    counts[kind === 'entity' ? 'image' : kind] += 1
    counts.total += 1
  }
  return counts
}

// 按入口读取真实模式；无模式模型以空键读取根层，不把隐藏模式模型当成无模式模型。
function capabilityKeys(model: CanvasModel, display: ModelDisplay): string[] {
  const entries = Object.entries(getCanvasModelCapabilities(model))
  return entries.length ? entries.filter(([, item]) => display === 'node' || item.show_in_chat === true).map(([key]) => key) : ['']
}

// 模型和模式身份先于数量校验，防止失效选择因没有 materials 而绕过发送门禁。
export function getModelSelectionReason(model: CanvasModel | undefined, capabilityKey: string, counts: MaterialCounts, display: ModelDisplay): string | undefined {
  if (!model) return '请选择可用模型'
  if (!capabilityKeys(model, display).includes(capabilityKey)) return '请选择可用模式'
  return getMaterialLimitReason(getCanvasModelSettings(model, capabilityKey)?.materials, counts)
}

// 手选模型时保留可点的原模式，否则按该入口菜单顺序选首个可点模式；无可用项时不切换。
export function findModelSwitchSelection(model: CanvasModel | undefined, currentKey: string, counts: MaterialCounts, display: ModelDisplay): ModelSelection | undefined {
  if (!model) return
  const capabilityKey = !getModelSelectionReason(model, currentKey, counts, display) ? currentKey
    : capabilityKeys(model, display).find(key => !getModelSelectionReason(model, key, counts, display))
  // 空键是无模式模型的有效根层选择，不能用真值判断过滤。
  if (capabilityKey !== undefined) return { modelId: model.id, capabilityKey }
}

// 素材变化时优先当前模型的全能参考，再查目录内全能参考，最后按目录顺序兜底；普通重渲染保留有效手选。
export function findAvailableModelSelection(models: CanvasModel[], selection: ModelSelection, counts: MaterialCounts, display: ModelDisplay, preferReference = false): ModelSelection | undefined {
  const current = models.find(model => model.id === selection.modelId)
  if ((!preferReference || !counts.total) && current && !getModelSelectionReason(current, selection.capabilityKey, counts, display)) return selection
  if (counts.total > 0) {
    // 使用协议模式键，不根据展示名称或模型名称猜测能力；隐藏模式仍按入口过滤。
    const capabilityKey = 'multi_reference_to_video'
    for (const model of current ? [current, ...models.filter(item => item.id !== current.id)] : models) {
      if (!getModelSelectionReason(model, capabilityKey, counts, display)) return { modelId: model.id, capabilityKey }
    }
  }
  for (const model of models) {
    for (const capabilityKey of capabilityKeys(model, display)) {
      if (!getModelSelectionReason(model, capabilityKey, counts, display)) return { modelId: model.id, capabilityKey }
    }
  }
}
