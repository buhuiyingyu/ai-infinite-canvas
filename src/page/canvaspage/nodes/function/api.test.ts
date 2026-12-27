// @vitest-environment jsdom
// 验证节点动作的协议校验、整图新增聚焦与历史操作隔离。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { executeGraphNodeAction } from '@/api/canvasGraphActions'
import { useRFStore } from '@/stores/canvasStore'
import { useUIStore } from '@/stores/uiStore'
import { toReactFlowNodes, type CanvasGraph, type GraphNode } from '../../graphDocument'
import { CANVAS_NODE_FOCUS_EVENT } from '../../canvasNodeFocus'
import { getNodeSize } from '../../utils/nodeBounds'
import { executeNodeApiAction } from './api'
import { submitCanvasJob } from '../../runner/canvasGeneration'

vi.mock('@/api/canvasGraphActions', () => ({ executeGraphNodeAction: vi.fn() }))
vi.mock('../../runner/canvasGeneration', () => ({ submitCanvasJob: vi.fn(async () => undefined) }))

it('拒绝旧节点字段和错误 ID，接受后端原始节点', async () => {
  const canvasState = useRFStore.getState()
  const uiState = useUIStore.getState()
  const node: GraphNode = {
    id: 'node-1', version: 0, node_type: 'task', kind: 'text', name: '测试节点', group_id: null,
    position: { x: 0, y: 0 }, size: { width: 200, height: 160 },
    status: { state: 'idle', job_id: null, error: null },
    connections: { incoming: [], outgoing: [] }, inputs: {},
    content: { selected_result_id: null, results: [] },
  }
  try {
    useUIStore.getState().setCurrentFlow({ id: 'graph-1' })
    useRFStore.setState({ nodes: [{ id: node.id, type: 'taskNode', position: node.position, data: { kind: node.kind, inputs: {} } }], edges: [] })

    // 下划线运行 ID 必须进入统一生成，不能误落到旧节点动作接口。
    await executeNodeApiAction(node.id, 'run_node')
    expect(submitCanvasJob).toHaveBeenCalledWith('text', node.id)
    expect(executeGraphNodeAction).not.toHaveBeenCalled()

    vi.mocked(executeGraphNodeAction).mockResolvedValueOnce({ node: { ...node, id: 'wrong-id' } })
    await expect(executeNodeApiAction(node.id, 'run_image_edit')).rejects.toThrow('节点操作响应 ID 不匹配')

    vi.mocked(executeGraphNodeAction).mockResolvedValueOnce({ node: { ...node, ports: [] } as GraphNode })
    await expect(executeNodeApiAction(node.id, 'run_image_edit')).rejects.toThrow('已删除的 ports/ui')
    vi.mocked(executeGraphNodeAction).mockResolvedValueOnce({ node: { ...node, ui: { editor: [], action: [] } } as GraphNode })
    await expect(executeNodeApiAction(node.id, 'run_image_edit')).rejects.toThrow('已删除的 ports/ui')

    vi.mocked(executeGraphNodeAction).mockResolvedValueOnce({ node })
    await executeNodeApiAction(node.id, 'run_image_edit')
    expect(executeGraphNodeAction).toHaveBeenLastCalledWith({ graphId: 'graph-1', nodeId: node.id, actionId: 'run_image_edit', inputs: {} })
    expect(useRFStore.getState().nodes[0].data.graphNode).toEqual(node)
    expect(useRFStore.getState().nodes[0].data).not.toHaveProperty('ui')
    expect(useRFStore.getState().nodes[0].data).not.toHaveProperty('ports')
  } finally {
    useRFStore.setState(canvasState)
    useUIStore.setState(uiState)
    vi.mocked(executeGraphNodeAction).mockReset()
    vi.mocked(submitCanvasJob).mockClear()
  }
})

describe('整图动作的新增聚焦', () => {
  const canvasState = useRFStore.getState()
  const uiState = useUIStore.getState()
  const notified = vi.fn()
  // 沿用现有文本节点样例，仅通过不同 ID 表达新增身份。
  const makeNode = (id: string): GraphNode => ({
    id, version: 0, node_type: 'task', kind: 'text', source: 'generate', name: id, group_id: null,
    position: { x: 100, y: 40 }, size: { width: 200, height: 160 },
    status: { state: 'idle', job_id: null, error: null }, connections: { incoming: [], outgoing: [] },
    inputs: {}, content: { selected_result_id: null, results: [] },
  })
  // 使用真实整图投影与 Store 加载，网络响应是唯一替换边界。
  const makeGraph = (ids: string[]): CanvasGraph => ({
    format: 'canvas-graph', version: 1, graphId: 'graph-1', revision: 0, name: '动作回写', maxGroupDepth: 1,
    viewport: { x: 0, y: 0, zoom: 1 }, creationOptions: [], canvasActions: [], nodes: ids.map(makeNode),
  })
  beforeEach(() => {
    notified.mockClear()
    vi.mocked(executeGraphNodeAction).mockReset()
    useUIStore.setState({ currentFlow: { ...uiState.currentFlow, id: 'graph-1' }, viewOnly: false, pendingInitialView: null })
    useRFStore.setState({ nodes: toReactFlowNodes({ nodes: [makeNode('old')] }), edges: [], historyPast: [], historyFuture: [] })
    window.addEventListener(CANVAS_NODE_FOCUS_EVENT, notified)
  })
  afterEach(() => {
    window.removeEventListener(CANVAS_NODE_FOCUS_EVENT, notified)
    useRFStore.setState(canvasState)
    useUIStore.setState(uiState)
    vi.mocked(executeGraphNodeAction).mockReset()
  })
  it.each([1, 3])('整图新增 %s 个节点只通知一批，重复回写和撤销重做不追加通知', async count => {
    const added = Array.from({ length: count }, (_, index) => `new-${index}`)
    vi.mocked(executeGraphNodeAction).mockResolvedValue({ graph: makeGraph(['old', ...added]) })
    await executeNodeApiAction('old', 'run_image_edit')
    expect(notified).toHaveBeenCalledTimes(1)
    expect(notified.mock.calls[0][0].detail).toMatchObject({ flowId: 'graph-1', ids: added, showAll: true })
    expect(useRFStore.getState().nodes.map(node => node.id)).toEqual(['old', ...added])
    useRFStore.getState().undo()
    expect(useRFStore.getState().nodes.map(node => node.id)).toEqual(['old'])
    useRFStore.getState().redo()
    expect(useRFStore.getState().nodes.map(node => node.id)).toEqual(['old', ...added])
    await executeNodeApiAction('old', 'run_image_edit')
    expect(notified).toHaveBeenCalledTimes(1)
  })
  it('整图动作按新增卡片实际入线落位，屏幕外的上游优先于操作节点', async () => {
    const graph = makeGraph(['old', 'reference', 'output'])
    const [, reference, output] = graph.nodes
    reference.position = { x: 5400, y: -7200 }
    useRFStore.setState({ nodes: toReactFlowNodes({ nodes: graph.nodes.slice(0, 2) }) })
    reference.connections.outgoing.push({ id: output.id, role: 'text', order: 0 })
    output.connections.incoming.push({ id: reference.id, role: 'text', order: 0 })
    vi.mocked(executeGraphNodeAction).mockResolvedValueOnce({ graph })
    await executeNodeApiAction('old', 'run_image_edit')
    const [, upstream, added] = useRFStore.getState().nodes
    expect(added.position).toEqual({ x: 5400 + getNodeSize(upstream).w + 80, y: -7200 })
    expect(notified).toHaveBeenCalledTimes(1)
  })
  it('请求期间已加入节点时拒绝覆盖整图，保留本地操作', async () => {
    let resolve!: (value: { graph: CanvasGraph }) => void
    vi.mocked(executeGraphNodeAction).mockReturnValue(new Promise(done => { resolve = done }))
    const pending = executeNodeApiAction('old', 'run_image_edit')
    useRFStore.getState().appendImportedNodes(toReactFlowNodes({ nodes: [makeNode('concurrent')] }))
    notified.mockClear()
    resolve({ graph: makeGraph(['old', 'concurrent', 'new']) })
    await expect(pending).rejects.toThrow('画布内容已修改')
    expect(notified).not.toHaveBeenCalled()
    expect(useRFStore.getState().nodes.map(node => node.id)).toEqual(['old', 'concurrent'])
  })
  it('仅更新已有节点、删除节点和单节点响应都不聚焦', async () => {
    vi.mocked(executeGraphNodeAction).mockResolvedValueOnce({ graph: makeGraph(['old']) })
      .mockResolvedValueOnce({ node: makeNode('old') })
      .mockResolvedValueOnce({ graph: makeGraph([]) })
    await executeNodeApiAction('old', 'run_image_edit')
    await executeNodeApiAction('old', 'run_image_edit')
    await executeNodeApiAction('old', 'run_image_edit')
    expect(useRFStore.getState().nodes).toEqual([])
    expect(notified).not.toHaveBeenCalled()
  })
  it('无效整图不会写入节点或发出聚焦', async () => {
    const graph = makeGraph(['old', 'new'])
    graph.nodes[1].id = 'old'
    vi.mocked(executeGraphNodeAction).mockResolvedValue({ graph })
    await expect(executeNodeApiAction('old', 'run_image_edit')).rejects.toThrow('数据无效')
    expect(useRFStore.getState().nodes.map(node => node.id)).toEqual(['old'])
    expect(notified).not.toHaveBeenCalled()
  })
  it('切换画布后迟到的整图既不回写也不聚焦', async () => {
    vi.mocked(executeGraphNodeAction).mockResolvedValue({ graph: makeGraph(['old', 'new']) })
    const pending = executeNodeApiAction('old', 'run_image_edit')
    useUIStore.getState().setCurrentFlow({ id: 'other' })
    await pending
    expect(useRFStore.getState().nodes.map(node => node.id)).toEqual(['old'])
    expect(notified).not.toHaveBeenCalled()
  })
})
