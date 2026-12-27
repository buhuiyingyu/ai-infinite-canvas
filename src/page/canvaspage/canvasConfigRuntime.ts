// 将服务端画布配置解释为当前画布的创建默认值、动作入口与连线判断。
import { getCanvasModelCapabilities, getCanvasModelSettings } from '@/lib/models/canvasModelCatalog'
import type { CanvasConfigData, CanvasNodeTemplatesData, CanvasNodeTypeConfig, CanvasToolbarItem, CanvasTemplateNode, CanvasGroupTemplate } from '@/api/canvasConfig'
import type { CanvasModel, CanvasModelNodeType, CanvasModelParameterValue } from '@/api/canvasModels'
import { graphNodeToRuntimeData, type GraphNodeAction, type GraphNode } from './graphDocument'
import { groupDataToGraphNode } from './canvasGroupData'

export type CanvasConfigBundle = { config: CanvasConfigData; templates: CanvasNodeTemplatesData; models: CanvasModel[] }

/** 深拷贝组模板并替换本次身份与布局；组根不携带成员归属字段。 */
export function buildGroupNodeData(template: CanvasGroupTemplate, id: string, name: string, position: GraphNode['position'], size: GraphNode['size']): Record<string, unknown> {
  const groupData = { ...structuredClone(template), id, name, position: { ...position }, size: { ...size } }
  if (groupData.node_type !== 'group' || groupData.kind !== 'group') throw new Error('组节点模板类型无效')
  const graphNode = groupDataToGraphNode({ ...groupData, node_type: 'group', kind: 'group' })
  return { ...graphNodeToRuntimeData(graphNode), isGroup: true }
}
// 模型仅从模板 inputs.model.id 读取；不读取历史顶层模型字段。
export function readCanvasNodeModel(data: any): string {
  return typeof data?.inputs?.model?.id === 'string' ? data.inputs.model.id : ''
}

// 浅拷贝节点已有参数供模型控件读取；目录与节点使用同一 key，不改名或改写参数值。
export function readCanvasNodeParameters(data: any): Record<string, CanvasModelParameterValue> {
  const parameters = data?.inputs?.parameters
  if (!parameters || typeof parameters !== 'object' || Array.isArray(parameters)) return {}
  return Object.fromEntries(Object.entries(parameters as Record<string, CanvasModelParameterValue>))
}

// 手动创建菜单只使用服务端可用标记，不按节点类型或模板集合补造入口。
export function listVisibleCanvasNodeTypes(config: CanvasConfigData): CanvasNodeTypeConfig[] {
  return config.node_types.filter(item => item.canvas_available === true)
}

// 从完整模板建立空白节点；当前模型声明的默认参数无需模板逐项占位，节点其他结构保持原样。
export function buildTaskNodeDefaults(kind: CanvasModelNodeType | 'entity', bundle: CanvasConfigBundle): Record<string, unknown> {
  const node = structuredClone(bundle.templates.templates[kind].nodes[0]) as CanvasTemplateNode
  // 先确认模板自身具备运行必需的容器，不能通过清空占位的操作补出缺失容器。
  graphNodeToRuntimeData(node as unknown as GraphNode)
  if (!Array.isArray(node.connections.incoming) || !Array.isArray(node.connections.outgoing) || !Array.isArray(node.content.results)) {
    throw new Error('节点模板缺少连接或结果数组')
  }
  const nodeType = bundle.config.node_types.find(item => item.id === kind)
  const capabilityId = nodeType?.default_capability
  const model = bundle.models.find(item => item.id === nodeType?.default_model?.id && item.node_type === kind)
  node.connections = { ...node.connections, incoming: [], outgoing: [] }
  if (kind !== 'entity') node.content = { ...node.content, selected_result_id: '', results: [] }
  if (node.inputs.media_inputs) node.inputs.media_inputs = []
  // 配置默认能力只有在当前模型自身声明时才属于本次模型选择。
  const selectedCapability = model && typeof capabilityId === 'string' && Object.prototype.hasOwnProperty.call(getCanvasModelCapabilities(model), capabilityId)
    ? capabilityId : ''
  if (selectedCapability) node.inputs.capability = selectedCapability
  else delete node.inputs.capability
  if (node.inputs.model && model) {
    if (!Object.prototype.hasOwnProperty.call(node.inputs.model, 'id')) throw new Error('节点模板缺少 inputs.model.id')
    node.inputs.model.id = model.id
  }
  // 空白模板提供节点结构，当前模型层级决定参数集合；不带入其他模式的模板占位。
  const parameters = Object.fromEntries((getCanvasModelSettings(model ?? undefined, selectedCapability)?.params ?? []).flatMap(parameter => {
    const value = parameter.fixed !== undefined ? parameter.fixed : parameter.default
    return value === undefined ? [] : [[parameter.key, value]]
  }))
  if (Object.keys(parameters).length) node.inputs.parameters = parameters
  else delete node.inputs.parameters
  return graphNodeToRuntimeData(node as unknown as GraphNode)
}

// 将当前模型／模式声明的选择原值写入节点，动态参数按原键保存，切换后不携带旧层参数或补缺值。
export function buildCanvasModelSelectionPatch(kind: CanvasModelNodeType, selection: {
  modelId: string; capabilityKey: string; parameterValues: Record<string, CanvasModelParameterValue>
}, bundle: CanvasConfigBundle, currentInputs: unknown): Record<string, unknown> {
  // 选择项来自接口目录，按目录原 key 写入节点。
  const model = bundle.models.find(item => item.id === selection.modelId && item.node_type === kind)
  if (!model) throw new Error('所选模型不可用，请重新选择')
  const modelSettings = getCanvasModelSettings(model, selection.capabilityKey)
  if (!currentInputs || typeof currentInputs !== 'object' || Array.isArray(currentInputs)) throw new Error('节点缺少 inputs，无法修改模型')
  const inputs = structuredClone(currentInputs) as Record<string, unknown>
  if (!inputs.model || typeof inputs.model !== 'object' || Array.isArray(inputs.model)) throw new Error('节点缺少 inputs.model，无法修改模型')
  if (!Object.prototype.hasOwnProperty.call(inputs.model, 'id')) throw new Error('节点缺少 inputs.model.id，无法修改模型')
  // 只读选择对象自身的键；fromEntries 将 constructor、__proto__ 等名称也作为普通数据保存。
  const parameters = Object.fromEntries((modelSettings?.params ?? []).flatMap(parameter => {
    if (!Object.prototype.hasOwnProperty.call(selection.parameterValues, parameter.key)) return []
    const selected = selection.parameterValues[parameter.key]
    return selected === undefined ? [] : [[parameter.key, selected]]
  }))
  // 模型版本只保留当前输入原值；缺失时也不补版本字段。
  inputs.model = { ...(inputs.model as object), id: model.id }
  // 无模式与空参数均不保留旧输入层。
  if (selection.capabilityKey && modelSettings) inputs.capability = selection.capabilityKey
  else delete inputs.capability
  if (Object.keys(parameters).length) inputs.parameters = parameters
  else delete inputs.parameters
  return { inputs }
}

// 槽位只决定展示，图标名称原样传递；空文案按钮仍用动作名称提供可访问名称。
export function resolveCanvasToolbarItems(items: CanvasToolbarItem[], config: CanvasConfigData, scope: 'node' | 'group'): GraphNodeAction[] {
  return items.flatMap((item, index) => {
    const action = config.actions.find(candidate => candidate.id === item.action && candidate.scope === scope)
    if (!action) return []
    return [{
      id: action.id,
      label: item.label === '' ? action.label : item.label,
      display: item.label === '' ? 'icon' as const : 'icon-label' as const,
      activeLabel: action.activeLabel,
      ...(action.icon !== undefined ? { icon: action.icon } : null),
      dividerBefore: index > 0 && item.divider_before === true,
    }]
  })
}

// Try 只以已有结果的上游类型匹配，按服务端顺序合并全部命中槽位并去重。
export function resolveCanvasTryActionIds(kind: CanvasNodeTypeConfig['id'], upstream: ReadonlySet<string>, config: CanvasConfigData): string[] {
  const slots = config.node_types.find(item => item.id === kind)?.slots.try ?? []
  return [...new Set(slots.filter(slot => slot.upstream === 'none' ? upstream.size === 0 : upstream.has(slot.upstream)).flatMap(slot => slot.actions))]
}

// 缺少组合配置时禁止连接；自连、重复、成环与端口校验由调用方继续负责。
export function isCanvasConnectionAllowed(source: string | null | undefined, target: string | null | undefined, config: CanvasConfigData): boolean {
  if (!source || !target || source === 'group' || target === 'group') return false
  return config.connection_rules.find(rule => rule.source === source && rule.target === target)?.allowed === true
}
