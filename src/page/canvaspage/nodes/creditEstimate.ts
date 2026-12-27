// 仅按直接上游连线组装积分预估，不读取 @ 引用，不修改节点或生成请求。
import type { Edge, Node } from '@xyflow/react'
import type { CanvasConfigData, CanvasTemplateNode } from '@/api/canvasConfig'
import type { CanvasModel } from '@/api/canvasModels'
import type { ModelCreditEstimateRequest } from '@/api/modelCredits'
import { getCanvasModelSettings } from '@/lib/models/canvasModelCatalog'
import { readCanvasNodeModel, readCanvasNodeParameters } from '../canvasConfigRuntime'
import { selectedCanvasResult } from '../canvasContent'
import { isCanvasUploadPlaceholder } from '../import/canvasUploadPlaceholder'

export type NodeCreditEstimateInput = { request: ModelCreditEstimateRequest | null; reason: string }

// 仅比较预估相关业务字段；位置、尺寸、选择、视口、出线及无关节点不进入订阅键，也不执行积分计算。
export function nodeCreditEstimateDependencyKey(nodeId: string, nodes: Node[], edges: Edge[]): string {
  const nodeById = new Map(nodes.map(node => [node.id, node]))
  const target = nodeById.get(nodeId)
  const inputs = target?.data.inputs as CanvasTemplateNode['inputs'] | undefined
  return JSON.stringify({
    target: target && { kind: target.data.kind, model: inputs?.model?.id, capability: inputs?.capability,
      parameters: inputs?.parameters, referenceOrder: target.data.upstreamReferenceOrder },
    incoming: edges.filter(edge => edge.target === nodeId).map(edge => {
      const source = nodeById.get(edge.source)
      return { id: edge.id, source: edge.source, sourceHandle: edge.sourceHandle, targetHandle: edge.targetHandle,
        role: edge.data?.role, order: edge.data?.order,
        reference: source && { kind: source.data.kind, placeholder: isCanvasUploadPlaceholder(source), content: source.data.content } }
    }),
  })
}

// 按模型参数白名单与直接入线生成预估请求，累加视频所选结果的秒数；全部缺失时省略 reference。
// 未就绪引用仍阻止预估，文本只读取所选正文而不回退提示词。
export function buildNodeCreditEstimate(
  nodeId: string, prompt: string, nodes: Node[], edges: Edge[],
  config: CanvasConfigData, models: CanvasModel[],
): NodeCreditEstimateInput {
  const nodeById = new Map(nodes.map(node => [node.id, node]))
  const target = nodeById.get(nodeId)
  if (!target) return { request: null, reason: '当前节点已不存在' }
  const modelCode = readCanvasNodeModel(target.data)
  const model = models.find(item => item.id === modelCode && item.node_type === target.data.kind)
  if (!model) return { request: null, reason: '请选择可用模型' }
  const inputs = target.data.inputs as { capability?: string }
  const settings = getCanvasModelSettings(model, inputs.capability ?? '')
  const current = readCanvasNodeParameters(target.data)
  const allowed = new Set(config.estimate_parameter_keys.config)
  // 稳定字段顺序使相同请求不会因模型目录排序改变而重复发起，不补默认值。
  const values = Object.fromEntries((settings?.params ?? []).filter(parameter =>
    allowed.has(parameter.key) && Object.prototype.hasOwnProperty.call(current, parameter.key),
  ).sort((a, b) => a.key.localeCompare(b.key)).map(parameter => [parameter.key, current[parameter.key]]))
  // 连线层已限制同一来源不能重复连接，预估直接消费入线，不再按来源去重。
  const sources = edges.filter(edge => edge.target === nodeId).map(edge => edge.source)
  const order = target.data.upstreamReferenceOrder as string[] | undefined
  const ranks = new Map((order ?? []).map((id, index) => [id, index]))
  sources.sort((a, b) => (ranks.get(a) ?? Infinity) - (ranks.get(b) ?? Infinity))
  let images = 0
  let videos = 0
  let referenceSeconds: number | undefined
  const paragraphs = [prompt]
  for (const id of sources) {
    const source = nodeById.get(id)
    if (!source || isCanvasUploadPlaceholder(source)) return { request: null, reason: '参考素材尚未就绪' }
    const kind = source.data.kind
    if (kind === 'entity') { images += 1; continue }
    if (kind !== 'image' && kind !== 'video' && kind !== 'text') continue
    const result = selectedCanvasResult(source.data)
    if (!result) return { request: null, reason: '参考素材尚未就绪' }
    if (kind === 'text') {
      // 正文可为空；空段不计入，HTML 正文仍按现有结果协议原样传递。
      paragraphs.push(result.text ?? '')
    } else {
      if (!result.http_url) return { request: null, reason: '参考素材尚未就绪' }
      if (kind === 'image') images += 1
      else {
        videos += 1
        // 秒数字段缺失或为 null 时跳过；0 正常累计，不探测媒体或从其他字段补算。
        if (result.duration_seconds != null) referenceSeconds = (referenceSeconds ?? 0) + result.duration_seconds
      }
    }
  }
  const combinedPrompt = paragraphs.filter(part => part.trim()).join('\n\n')
  // 预估允许空文案，模型参数和参考数量仍可计价；实际生成是否允许发送由原生成流程决定。
  return { request: { modelCode, prompt: combinedPrompt, values: {
    ...values, count: 1, output_images: 1, reference_image: images, reference_video: videos,
    ...(referenceSeconds === undefined ? {} : { reference: referenceSeconds }),
  } }, reason: '' }
}
