// 执行节点 API 动作并回写响应；整图新增节点复用统一聚焦入口。
import { useUIStore } from '@/stores/uiStore'
import { useRFStore } from '@/stores/canvasStore'
import { executeGraphNodeAction } from '@/api/canvasGraphActions'
import { projectCanvasGraph } from '@/lib/flows/flowGraphAdapter'
import { submitCanvasJob } from '../../runner/canvasGeneration'
import { requestCanvasNodeFocus, captureCanvasInteraction } from '../../canvasNodeFocus'
import { adjacentCanvasPosition, placeConnectedCanvasNodes } from '../../canvasPlacement'

// run_node 使用统一生成；整图新增根节点按响应入线定位，无入线时沿用操作来源。
export async function executeNodeApiAction(nodeId: string, actionId: string): Promise<void> {
  const started = useUIStore.getState()
  const graphId = started.currentFlow.id
  if (!graphId) throw new Error('请先保存画布，再执行节点操作')
  const data = useRFStore.getState().nodes.find(node => node.id === nodeId)?.data
  if (!data) throw new Error('节点已不存在')
  if (actionId === 'run_node') {
    const kind = data.kind
    if (kind !== 'text' && kind !== 'image' && kind !== 'video') throw new Error('当前节点没有已接入的生成接口')
    await submitCanvasJob(kind, nodeId)
    return
  }
  if (!data.inputs || typeof data.inputs !== 'object' || Array.isArray(data.inputs)) throw new Error('节点缺少 inputs，无法执行操作')
  const inputs = data.inputs as Record<string, unknown>
  const initial = useRFStore.getState()
  const anchor = adjacentCanvasPosition(initial.nodes, nodeId)
  const interactionVersion = captureCanvasInteraction()
  // 位置、测量和选区不构成内容冲突；图结构或业务内容变化后不能覆盖整图。
  const signature = (state: Pick<typeof initial, 'nodes' | 'edges'>) => JSON.stringify({
    nodes: state.nodes.map(node => ({ id: node.id, parentId: node.parentId, data: node.data })),
    edges: state.edges.map(({ selected: _selected, ...edge }) => edge),
  })
  const original = signature(initial)
  const { node, graph } = await executeGraphNodeAction({ graphId, nodeId, actionId, inputs })
  const currentUi = useUIStore.getState()
  const current = useRFStore.getState()
  if (currentUi.viewOnly || currentUi.currentFlow.id !== graphId || currentUi.currentProject?.id !== started.currentProject?.id
    || !current.nodes.some(item => item.id === nodeId)) return
  if (graph) {
    const projected = projectCanvasGraph(graphId, graph)
    if (signature(current) !== original) throw new Error('等待期间画布内容已修改，整图结果未应用')
    const byId = new Map(current.nodes.map(item => [item.id, item]))
    const incoming = projected.nodes.filter(item => !byId.has(item.id))
    const placed = placeConnectedCanvasNodes(current.nodes, incoming, projected.edges, { sourceIds: [nodeId], anchor })
    const added = new Map(placed.map(item => [item.id, item]))
    projected.nodes = projected.nodes.map(item => {
      const previous = byId.get(item.id)
      return previous ? { ...item, position: previous.position, parentId: previous.parentId, selected: previous.selected,
        style: previous.style, measured: previous.measured } : added.get(item.id)!
    })
    current.load(projected, { layout: 'preserve' })
    requestCanvasNodeFocus([...added.keys()], { canvasFlowId: graphId, interactionVersion })
  }
  else if (node) {
    if (node.id !== nodeId) throw new Error('节点操作响应 ID 不匹配')
    if ('ports' in node || 'ui' in node) throw new Error('节点操作响应包含已删除的 ports/ui 字段')
    useRFStore.getState().replaceNodeFromServer(node)
  }
  else throw new Error('节点操作响应缺少 node 或 graph')
}

