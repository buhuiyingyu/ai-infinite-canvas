// 将生成节点的输入及参考卡片转换为单任务 front 请求，不读取素材 URL 或补造结果。
import type { Edge, Node } from '@xyflow/react'
import type { CanvasGenerationNode, CanvasGenerationParameters } from '@/api/canvasGeneration'
import { collectConnectedUpstreamAssetMentionRefs, collectConnectedUpstreamReferenceItems } from '../nodes/taskNode/upstreamReferences'
import { isCanvasUploadPlaceholder } from '../import/canvasUploadPlaceholder'
import { assertMediaInputIds, requireReferenceNodeId } from '../canvasReferenceId'
import { groupNodePromptMentions, nodePromptMaterials, readNodePromptMentions, remapNodePromptRange, selectNodePromptSlot } from '../nodes/function/nodePromptReferences'
import { matchesMentionRange } from '../chat/museRefs'
import { reconcileChatMentions } from '../chat/mention/chatMentionMaterials'
import { useCanvasModelCatalogStore } from '@/stores/canvasModelCatalogStore'
import { getCanvasModelSettings } from '@/lib/models/canvasModelCatalog'
import { buildSkillRefs, remapSkillsForMentions } from '@/page/components/skills/inlineSkill'

// 按当前模型层级和目录原 key 投影已有节点参数，不补默认值或改写隐藏值。
function readParameters(node: CanvasGenerationNode): CanvasGenerationParameters | undefined {
  const catalog = useCanvasModelCatalogStore.getState().response?.data.models ?? []
  const model = catalog.find(item => item.id === node.inputs.model?.id && item.node_type === node.kind)
  const settings = getCanvasModelSettings(model, node.inputs.capability ?? '')
  const current = node.inputs.parameters
  const parameters = Object.fromEntries((settings?.params ?? []).flatMap(parameter => {
    const field = parameter.key
    return current && Object.prototype.hasOwnProperty.call(current, field) ? [[field, current[field]]] : []
  }))
  return Object.keys(parameters).length ? structuredClone(parameters) : undefined
}

// 按来源节点 ID 聚合正文位置，保留同名素材和独立业务槽位，只修改发送副本。
export function prepareCanvasRequestNode(node: CanvasGenerationNode, nodes: Node[], edges: Edge[]): CanvasGenerationNode {
  const inputs = node.inputs
  if (typeof inputs.prompt !== 'string' || !inputs.prompt.trim()) throw new Error('请先填写生成描述')
  assertMediaInputIds(inputs.media_inputs)
  for (const link of node.connections.incoming) requireReferenceNodeId(link?.id)
  if (node.kind !== 'text' && node.content.results.length) throw new Error('请在生成节点中生成，已有结果不能作为新任务提交')
  const parameters = readParameters(node)
  const cards = collectConnectedUpstreamReferenceItems(nodes, edges, node.id)
  const materials = nodePromptMaterials(collectConnectedUpstreamAssetMentionRefs(nodes, edges, node.id))
  const explicit = inputs.media_inputs ?? []
  const savedMentions = readNodePromptMentions(inputs.prompt, materials, explicit)
  const { draft: prompt, mentions } = reconcileChatMentions(inputs.prompt, savedMentions, materials)
  const grouped = groupNodePromptMentions(prompt, mentions)
  const mediaInputs: CanvasGenerationNode['inputs']['media_inputs'] = explicit.map(ref => {
    const { id, type, name, range } = ref
    const mention = grouped.get(id)
    if (mention && ref === selectNodePromptSlot(inputs.prompt, explicit, id)) {
      return { id, type, name: mention.name, range: mention.range }
    }
    // 普通正文定位也可能与候选同名。只按正文变化平移范围，不凭名称判断是否删除了标签。
    const shifted = range?.flatMap(pair => {
      const next = prompt !== inputs.prompt ? remapNodePromptRange(pair, savedMentions, materials) : pair
      return next && (!mention || matchesMentionRange(prompt, name, next)) ? [next] : []
    })
    return { id, type, name, ...(shifted?.length ? { range: shifted } : {}) }
  })
  for (const card of cards) {
    requireReferenceNodeId(card.sourceNodeId)
    if (mediaInputs.some(ref => ref.id === card.sourceNodeId)) continue
    // 只有入线、没有显式引用的来源沿用节点 ID 命名，不从正文猜测绑定位置。
    mediaInputs.push({ id: card.sourceNodeId, type: card.sourceKind, name: card.sourceNodeId })
  }
  // 首尾帧按当前可见参考卡排序，避免旧显式引用顺序与界面上的首、尾图相反。
  const order = node.kind === 'video' && inputs.capability === 'first_last_frame_to_video'
    ? cards.map(card => card.sourceNodeId)
    : nodes.find(item => item.id === node.id)?.data.upstreamReferenceOrder
  if (Array.isArray(order) && order.length) {
    const ranks = new Map(order.map((id, index) => [id, index]))
    mediaInputs.sort((a, b) => (ranks.get(a.id) ?? Infinity) - (ranks.get(b.id) ?? Infinity))
  }
  // 上传占位不能被展示辅助函数过滤后静默漏传；有入线必须有真实可引用节点。
  for (const link of node.connections.incoming) {
    const source = nodes.find(item => item.id === link.id)
    if (!source) throw new Error('参考素材对应节点不存在')
    if (isCanvasUploadPlaceholder(source)) throw new Error('参考素材尚未就绪，请等待上传完成')
    if (!mediaInputs.some(ref => ref.id === link.id)) throw new Error('参考素材缺少对应输入')
  }
  const incoming = node.connections.incoming.map(ref => {
    const media = mediaInputs.find(item => item.id === ref.id)
    return { id: ref.id, role: media?.type ?? ref.role, order: ref.order }
  })
  const entities = new Set<string>()
  const ranges: Array<[number, number]> = []
  for (const ref of mediaInputs) {
    // 沿用引用自身 type 的入线与类型校验，不从来源节点推断缺失值。
    if (ref.id === node.id || !incoming.some(link => link.id === ref.id && link.role === ref.type)) throw new Error('参考素材缺少对应入线')
    const source = nodes.find(item => item.id === ref.id)
    if (!source || source.data.kind !== ref.type) throw new Error('参考素材类型与上游节点不一致')
    if (!['text', 'image', 'video', 'audio', 'entity'].includes(ref.type)) throw new Error('不支持的参考素材类型')
    if (typeof ref.name !== 'string' || !ref.name) throw new Error('参考素材名称不能为空')
    if (ref.type === 'entity') {
      if (entities.has(ref.id)) throw new Error('同一 Entity 不能重复引用')
      entities.add(ref.id)
    }
    for (const pair of ref.range ?? []) {
      if (!Array.isArray(pair) || pair.length !== 2) throw new Error('参考素材的每处定位必须包含起止两个整数')
      const [start, end] = pair
      // 无 Skill 时协议允许一般正文定位；不能把 LC 专用约束强加给所有媒体请求。
      const cutsSurrogate = [start, end].some(index => /[\uD800-\uDBFF]/.test(prompt.charAt(index - 1)) && /[\uDC00-\uDFFF]/.test(prompt.charAt(index)))
      if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end <= start || end > prompt.length || cutsSurrogate) throw new Error('参考素材正文定位无效')
      if (inputs.skill_refs?.length && !matchesMentionRange(prompt, ref.name, pair)) throw new Error('参考素材的 @ 定位已失效，请重新引用')
      if (inputs.skill_refs?.length && ranges.some(([left, right]) => start < right && end > left)) throw new Error('参考素材的 @ 定位不能重叠')
      ranges.push([start, end])
    }
  }
  // 请求只投影第 8 章字段；历史失败错误留在画布节点，不能随新生成请求发送。
  return { id: node.id, version: node.version, node_type: node.node_type, kind: node.kind, source: node.source,
    name: node.name, group_id: node.group_id,
    status: { state: node.status.state, job_id: node.status.job_id, error: null },
    content: { selected_result_id: node.content.selected_result_id, results: node.content.results },
    connections: { incoming, outgoing: node.connections.outgoing.map(({ id, role, order }) => ({ id, role, order })) }, inputs: {
    prompt, model: { ...inputs.model }, skill_refs: buildSkillRefs(prompt, remapSkillsForMentions(inputs.prompt, inputs.skill_refs, savedMentions, materials)), media_inputs: mediaInputs,
    ...(parameters !== undefined ? { parameters } : {}),
    ...(node.kind === 'video' && inputs.capability && useCanvasModelCatalogStore.getState().response?.data.models
      .some(item => item.id === inputs.model?.id && item.node_type === 'video' && Object.prototype.hasOwnProperty.call(item.capabilities ?? {}, inputs.capability!))
      ? { capability: inputs.capability } : {}),
  } }
}
