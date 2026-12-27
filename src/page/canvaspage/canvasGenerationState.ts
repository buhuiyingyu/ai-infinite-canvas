// 汇集节点结果与素材计数，并统一非生成节点异常或加载时的操作区隐藏条件。
import { CANVAS_UPLOAD_PLACEHOLDER } from './import/canvasUploadPlaceholder'
import { resolveTextNodePlainText } from './nodes/taskNode/textNodeContent'
import { selectedCanvasResult } from './canvasContent'
import type { Edge, Node } from '@xyflow/react'
import type { MaterialCounts } from '@/lib/models/canvasModelAvailability'
import { countMediaKinds } from '@/lib/models/canvasModelAvailability'
import type { CanvasMediaInput } from '@/api/canvasGeneration'

export type CanvasMaterial = { id: string; type: string; role?: string; edgeId?: string }
export type CanvasMaterials = { items: CanvasMaterial[]; counts: MaterialCounts }

// 只隐藏明确的非生成来源及上传占位；loading 接收组件的提交／上传运行态，不改写节点或生成节点原有显隐规则。
export function shouldHideNonGenerationNodeActions(data: Record<string, unknown>, loading = false): boolean {
  if (data.source === 'generate') return false
  const nonGeneration = data.source === 'upload' || data.source === 'archives' || data.source === 'entity' || data[CANVAS_UPLOAD_PLACEHOLDER] === true
  // generationError 是当前浏览器异常；lastError 可能残留，只随 error 状态生效。
  return nonGeneration && (loading || data.status === 'submitting' || data.status === 'queued' || data.status === 'running' || data.status === 'error' || Boolean(data.generationError))
}

// 普通节点只看当前选中项；Entity 本身就是引用素材，不能因缺少图片预览地址而漏计。
export function hasCanvasNodeResult(data: Record<string, unknown>): boolean {
  const kind = String(data.kind)
  // 文本按所选生成结果或手写正文判断；清空所选结果后不回退提示词。
  if (kind === 'text') return Boolean(resolveTextNodePlainText(data).trim())
  if (kind === 'entity') return true
  const result = selectedCanvasResult(data)
  return typeof result?.http_url === 'string' && Boolean(result.http_url.trim())
}

// 合并连线和规范引用计算界面素材数量；无结果节点不计数，Entity 沿用共用的一主体一图片规则。
export function collectCanvasMaterials(nodeId: string, nodes: Node[], edges: Edge[]): CanvasMaterials {
  const target = nodes.find(node => node.id === nodeId)
  const inputs = target?.data.inputs as { media_inputs?: Array<{ id: string }> } | undefined
  const links = edges.filter(edge => edge.target === nodeId).map(edge => ({ id: edge.source, role: edge.data?.role as string | undefined, edgeId: edge.id }))
  const refs = [...links, ...(inputs?.media_inputs ?? []).map(ref => ({ id: ref.id, role: undefined, edgeId: undefined }))]
  const items: CanvasMaterial[] = []
  const seen = new Set<string>()
  for (const ref of refs) {
    if (seen.has(ref.id)) continue
    seen.add(ref.id)
    const source = nodes.find(node => node.id === ref.id)
    if (source && hasCanvasNodeResult(source.data)) items.push({ id: source.id, type: String(source.data.kind), role: ref.role, edgeId: ref.edgeId })
  }
  const counts = countMediaKinds(items.map(item => item.type))
  return { items, counts }
}

// 每个显式槽位按 type 计一次，二维 range 中的重复 @ 不额外占用素材名额。
export function countCanvasRequestMaterials(nodeId: string, nodes: Node[], edges: Edge[]): MaterialCounts {
  const target = nodes.find(node => node.id === nodeId)
  const inputs = target?.data.inputs as { media_inputs?: CanvasMediaInput[] } | undefined
  const explicit = inputs?.media_inputs ?? []
  const linked = edges.filter(edge => edge.target === nodeId && !explicit.some(ref => ref.id === edge.source))
    .map(edge => nodes.find(node => node.id === edge.source))
    .flatMap(source => source && hasCanvasNodeResult(source.data) ? [String(source.data.kind)] : [])
  return countMediaKinds([...explicit.map(ref => ref.type), ...linked])
}

// 模型模式只读取节点现有输入，不按素材或画布配置推断。
export function resolveCanvasCapability(inputs: { capability?: string } | undefined): string {
  return inputs?.capability ?? ''
}
