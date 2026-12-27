// @vitest-environment jsdom
// 验证打组边界、解组选区、组内排列、选区断线、复制导入、节点补丁与连线同步、撤销保存及请求视口居中时的画布位置。
import type { Edge, Node } from '@xyflow/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { groupDataToGraphNode } from '@/page/canvaspage/canvasGroupData'
import { planGroupLayout } from '@/page/canvaspage/canvasGroupLayout'
import { getCanvasSelection, getMarqueeTarget } from '@/page/canvaspage/canvasSelection'
import { getSelectionLayout } from '@/page/canvaspage/utils/groupFrame'
import { getNodeAbsPosition, getNodeSize } from '@/page/canvaspage/utils/nodeBounds'
import { syncCanvasNodeConnections } from '@/page/canvaspage/canvasConnections'
import * as canvasConnections from '@/page/canvaspage/canvasConnections'
import { fromReactFlowGraph, toReactFlowNodes, toReactFlowEdges, ungroupGraphNode, removeGraphNode, validateCanvasGraph, type GraphNode } from '@/page/canvaspage/graphDocument'
import { useCanvasModelCatalogStore } from './canvasModelCatalogStore'
import type { CanvasNodeTemplatesData, CanvasConfigData } from '@/api/canvasConfig'
import templateSample from '@/page/canvaspage/fixtures/node-templates.http.json'
import type { NodePromptMediaInput } from '@/page/canvaspage/nodes/function/nodePromptReferences'
import { useRFStore } from './canvasStore'
import { useUIStore } from './uiStore'

const originalCatalog = useCanvasModelCatalogStore.getState()
const previousState = useRFStore.getState()

// 构造四类重新生成样例，使用当前 Skill 引用字段，结果占位和空值保持模板形态。
function regenerationFixture(kind: 'text' | 'image' | 'video' | 'audio'): GraphNode {
  return { id: '', version: 0, node_type: 'task', kind, source: 'generate', name: '', group_id: null,
    position: { x: 20, y: 40 }, size: { width: 200, height: 160 },
    status: { state: 'idle', job_id: null, error: null }, connections: { incoming: [], outgoing: [] },
    inputs: { prompt: '保留描述', skill_refs: [{ key: 'skill', name: '技能' }], model: { id: 'model', version: 'v1' },
      parameters: { enable_audio: false, duration_seconds: null }, media_inputs: [] },
    content: { selected_result_id: '', results: [{ id: '', media_type: kind }] } }
}

describe('重新生成副本', () => {
  it('只加载保存图也能接续同一上游的第二格并换行，撤销重做不移动旧卡', () => {
    const template = regenerationFixture('image')
    useCanvasModelCatalogStore.setState({
      templates: { templates: { image: { nodes: [template] } } } as unknown as CanvasNodeTemplatesData,
      config: { connection_rules: [{ source: 'image', target: 'image', allowed: true }] } as CanvasConfigData,
    })
    const source = { ...structuredClone(template), id: 'saved-upstream' }
    const first = { ...structuredClone(template), id: 'saved-output' }
    source.connections.outgoing.push({ id: first.id, role: 'image', order: 0 })
    first.connections.incoming.push({ id: source.id, role: 'image', order: 0 })
    const graph = { nodes: [source, first] }
    const nodes = toReactFlowNodes(graph)
    nodes[1].position = { x: nodes[0].position.x + getNodeSize(nodes[0]).w + 80, y: nodes[0].position.y }
    // 首项直接来自保存适配，当前页面没有运行过这组上游的排版。
    const saved = fromReactFlowGraph({ nodes, edges: toReactFlowEdges(graph), graphId: 'saved-flow', name: '', viewport: { x: 0, y: 0, zoom: 1 } })
    useRFStore.getState().load({ nodes: toReactFlowNodes(saved), edges: toReactFlowEdges(saved) }, { layout: 'preserve' })
    const secondId = useRFStore.getState().regenerateNode(first.id)
    const thirdId = useRFStore.getState().regenerateNode(first.id)
    const state = useRFStore.getState()
    const second = state.nodes.find(node => node.id === secondId)!
    const third = state.nodes.find(node => node.id === thirdId)!
    expect(second.position).toEqual({ x: nodes[1].position.x + getNodeSize(nodes[1]).w + 80, y: nodes[1].position.y })
    expect(third.position).toEqual({ x: nodes[1].position.x, y: nodes[1].position.y + Math.max(getNodeSize(nodes[1]).h, getNodeSize(second).h) + 80 })
    state.undo()
    expect(useRFStore.getState().nodes.map(node => node.position)).toEqual([...nodes.map(node => node.position), second.position])
    useRFStore.getState().redo()
    expect(useRFStore.getState().nodes.map(node => node.position)).toEqual(state.nodes.map(node => node.position))
  })

  it('模板缺失、来源不符、任务运行中、只读和未加载连线均不产生部分副本', () => {
    const original = { ...regenerationFixture('image'), id: 'original' }
    const nodes = toReactFlowNodes({ nodes: [original] })
    useRFStore.setState({ nodes, edges: [], historyPast: [], historyFuture: [] })
    useCanvasModelCatalogStore.setState({ templates: null })
    expect(() => useRFStore.getState().regenerateNode(original.id)).toThrow('模板')
    useCanvasModelCatalogStore.setState({ templates: { templates: { image: { nodes: [regenerationFixture('image')] } } } as unknown as CanvasNodeTemplatesData })
    nodes[0].data.source = 'upload'
    expect(() => useRFStore.getState().regenerateNode(original.id)).toThrow('不支持')
    nodes[0].data.source = 'generate'
    nodes[0].data.status = 'running'
    expect(() => useRFStore.getState().regenerateNode(original.id)).toThrow('等待')
    nodes[0].data.status = 'idle'
    const viewOnly = useUIStore.getState().viewOnly
    try {
      useUIStore.setState({ viewOnly: true })
      expect(() => useRFStore.getState().regenerateNode(original.id)).toThrow('只读')
    } finally { useUIStore.setState({ viewOnly }) }
    nodes[0].data.connections = { incoming: [{ id: 'unloaded', role: 'image', order: 0 }], outgoing: [] }
    expect(() => useRFStore.getState().regenerateNode(original.id)).toThrow('完整加载')
    expect(useRFStore.getState().nodes).toBe(nodes)
    expect(useRFStore.getState().historyPast).toHaveLength(0)
  })
  it.each(['text', 'image', 'video', 'audio'] as const)('%s 清空结果并保留引用绑定、扩展及组归属，连接保存后可撤销重做', kind => {
    const template = regenerationFixture(kind)
    useCanvasModelCatalogStore.setState({ templates: { templates: { [kind]: { nodes: [template] } } } as unknown as CanvasNodeTemplatesData,
      config: { connection_rules: [{ source: kind, target: kind, allowed: true }] } as CanvasConfigData })
    const target: GraphNode = { ...structuredClone(template), id: 'target', version: 7, name: '原节点', group_id: 'group',
      status: { state: 'success', job_id: 'old-job', error: null }, is_asset_registered: true, isAssetRegistered: true, backendExtension: { enabled: false },
      inputs: { ...template.inputs, capability: 'mode', prompt: '@引用 和 @引用', media_inputs: [
        { id: 'up', type: kind, name: '引用', range: [[0, 3], [6, 9]] },
        { id: 'up', type: kind, name: '业务槽位' },
      ] },
      content: { selected_result_id: 'result', results: [{ id: 'result', media_type: kind, asset_id: 'asset', http_url: '/old' }] },
      connections: { incoming: [{ id: 'up', role: kind, order: 0 }], outgoing: [{ id: 'down', role: kind, order: 0 }] } }
    const up = { ...structuredClone(template), id: 'up', connections: { incoming: [], outgoing: [{ id: 'target', role: kind, order: 0 }] } }
    const down = { ...structuredClone(template), id: 'down', connections: { incoming: [{ id: 'target', role: kind, order: 0 }], outgoing: [] } }
    const group: GraphNode = { ...structuredClone(template), id: 'group', node_type: 'group', kind: 'group', size: { width: 240, height: 220 } }
    delete group.group_id
    const originals = [group, up, target, down]
    const nodes = toReactFlowNodes({ nodes: originals })
    Object.assign(nodes[2].data, { jobId: 'old-job', generationError: { message: '旧错误' }, runToken: 'old', museTaskId: 'chat',
      poseMaskUrl: '/mask', referenceImages: ['/old'], sampleCount: 2 })
    const originalData = structuredClone(nodes[2].data)
    const originalEdges = toReactFlowEdges({ nodes: originals })
    useRFStore.setState({ nodes, edges: originalEdges, historyPast: [], historyFuture: [] })
    const createdId = useRFStore.getState().regenerateNode('target')
    const state = useRFStore.getState()
    const copy = state.nodes.find(node => !originals.some(original => original.id === node.id))!
    expect(copy.id).toMatch(/^[0-9a-f-]{36}$/)
    expect(createdId).toBe(copy.id)
    expect(copy.parentId).toBe('group')
    expect(copy.position.x).toBeGreaterThan(nodes[2].position.x + 200)
    expect(copy.data).toMatchObject({ version: 0, status: 'idle', sampleCount: 2, content: { selected_result_id: '', results: [] } })
    for (const key of ['jobId', 'generationError', 'runToken', 'museTaskId', 'poseMaskUrl', 'referenceImages']) expect(copy.data).not.toHaveProperty(key)
    const saved = fromReactFlowGraph({ nodes: state.nodes, edges: state.edges, graphId: 'f', name: '', viewport: { x: 0, y: 0, zoom: 1 } })
    const savedCopy = saved.nodes.find(node => node.id === copy.id)!
    expect(savedCopy.inputs).toEqual(target.inputs)
    expect(savedCopy).not.toHaveProperty('is_asset_registered')
    expect(savedCopy).not.toHaveProperty('isAssetRegistered')
    const copiedInputs = copy.data.inputs as { media_inputs: NodePromptMediaInput[] }
    const originalInputs = nodes[2].data.inputs as { media_inputs: NodePromptMediaInput[] }
    expect(copiedInputs.media_inputs).not.toBe(originalInputs.media_inputs)
    expect(copiedInputs.media_inputs[0]).not.toBe(originalInputs.media_inputs[0])
    expect(copiedInputs.media_inputs[0].range).not.toBe(originalInputs.media_inputs[0].range)
    expect(copiedInputs.media_inputs[0].range![1]).not.toBe(originalInputs.media_inputs[0].range![1])
    expect(savedCopy).toMatchObject({ id: copy.id, version: 0, backendExtension: { enabled: false }, status: { state: 'idle', job_id: null, error: null } })
    expect(savedCopy).not.toHaveProperty('isAssetRegistered')
    expect(validateCanvasGraph(saved)).toEqual([])
    expect(state.edges).toHaveLength(3)
    expect(state.edges.filter(edge => originalEdges.some(original => original.id === edge.id))).toEqual(originalEdges)
    expect(state.edges.filter(edge => edge.target === copy.id)).toMatchObject([{ source: 'up', target: copy.id }])
    expect(state.edges.filter(edge => edge.source === copy.id)).toEqual([])
    expect(copy.data.connections).toEqual({ incoming: target.connections.incoming, outgoing: [] })
    expect((copy.data.graphNode as GraphNode).connections).toEqual(copy.data.connections)
    expect(savedCopy.connections).toEqual(copy.data.connections)
    expect(state.nodes.find(node => node.id === 'down')!.data).toEqual(nodes[3].data)
    expect(state.nodes.find(node => node.id === 'target')!.data).toEqual(originalData)
    expect(state.historyPast).toHaveLength(1)
    useRFStore.getState().undo()
    expect(useRFStore.getState().nodes.map(node => node.id)).toEqual(originals.map(node => node.id))
    expect(useRFStore.getState().edges).toEqual(originalEdges)
    useRFStore.getState().redo()
    expect(useRFStore.getState().edges).toEqual(state.edges)
    expect(useRFStore.getState().nodes.some(node => node.id === copy.id)).toBe(true)
    expect(useRFStore.getState().nodes.find(node => node.id === copy.id)!.data.inputs).toEqual(target.inputs)
    const reloaded = toReactFlowNodes(JSON.parse(JSON.stringify(saved)))
    expect(reloaded.find(node => node.id === copy.id)!.data.content).toEqual({ selected_result_id: '', results: [] })
    expect(reloaded.find(node => node.id === copy.id)!.data.inputs).toEqual(target.inputs)
    expect(reloaded.find(node => node.id === copy.id)!.data.connections).toEqual(copy.data.connections)
    expect(toReactFlowEdges(JSON.parse(JSON.stringify(saved))).some(edge => edge.source === copy.id)).toBe(false)
  })

  it.each([0, 2])('%s 条上游入线时只继承入线及其顺序，不复制被当前规则禁止的出线', count => {
    const template = regenerationFixture('image')
    useCanvasModelCatalogStore.setState({ templates: { templates: { image: { nodes: [template] } } } as unknown as CanvasNodeTemplatesData,
      config: { connection_rules: [{ source: 'image', target: 'image', allowed: true }, { source: 'image', target: 'video', allowed: false }] } as CanvasConfigData })
    const upstream = Array.from({ length: count }, (_, index) => ({ ...structuredClone(template), id: `up-${index}`,
      position: { x: 5000 + index * 1000, y: -3500 + index * 800 },
      connections: { incoming: [], outgoing: [{ id: 'target', role: 'image', order: index }] } }))
    const target: GraphNode = { ...structuredClone(template), id: 'target', connections: {
      incoming: upstream.map((node, index) => ({ id: node.id, role: 'image', order: index })), outgoing: [{ id: 'down', role: 'image', order: 0 }] } }
    const down: GraphNode = { ...regenerationFixture('video'), id: 'down', connections: {
      incoming: [{ id: 'target', role: 'image', order: 0 }], outgoing: [] } }
    const originals = { nodes: [...upstream, target, down] }
    const edges = toReactFlowEdges(originals)
    useRFStore.setState({ nodes: toReactFlowNodes(originals), edges, historyPast: [], historyFuture: [] })
    const id = useRFStore.getState().regenerateNode('target')
    const state = useRFStore.getState()
    // 重新生成复用真实入线，仅在无入线时把原卡当作来源。
    const right = state.nodes.find(node => node.id === (count ? 'up-1' : 'target'))!
    expect(state.nodes.find(node => node.id === id)!.position).toEqual({
      x: right.position.x + getNodeSize(right).w + 80, y: count ? -3500 : target.position.y,
    })
    expect(state.edges).toHaveLength(edges.length + count)
    expect(state.edges.slice(0, edges.length)).toEqual(edges)
    expect(state.edges.filter(edge => edge.target === id).map(edge => ({ source: edge.source, sourceHandle: edge.sourceHandle,
      targetHandle: edge.targetHandle, data: edge.data }))).toEqual(edges.filter(edge => edge.target === 'target').map(edge => ({
      source: edge.source, sourceHandle: edge.sourceHandle, targetHandle: edge.targetHandle, data: edge.data })))
    expect(state.nodes.find(node => node.id === id)!.data.connections).toEqual({ incoming: target.connections.incoming, outgoing: [] })
    expect(state.nodes.find(node => node.id === 'down')!.data.connections).toEqual(down.connections)
  })
})

afterEach(() => {
  useCanvasModelCatalogStore.setState(originalCatalog)
  useRFStore.setState({
    nodes: previousState.nodes,
    edges: previousState.edges,
    nextGroupId: previousState.nextGroupId,
    lastGroupArrangeDirection: previousState.lastGroupArrangeDirection,
    clipboard: previousState.clipboard,
    deferredGraphEdit: previousState.deferredGraphEdit,
    historyPast: previousState.historyPast,
    historyFuture: previousState.historyFuture,
  })
})

// 构造不同可见宽高的直属成员，单独验证组内坐标和组框，不依赖浏览器测量时序。
function groupLayoutFixture(id: string, x = 100): Node[] {
  const group: Node = { id, type: 'groupNode', position: { x, y: 100 }, style: { width: 1200, height: 600 }, data: {} }
  const members = [[100, 60], [120, 140], [90, 100], [180, 100], [90, 60]].map(([width, height], i) => ({
    id: id + i, parentId: id, type: 'taskNode', position: { x: 80 + i * 210, y: 45 },
    measured: { width, height }, data: { kind: 'image', connections: { incoming: [], outgoing: [] } },
  }))
  return [group, ...members]
}

describe('组内节点排列', () => {
  it.each(['grid', 'all'] as const)('%s 按成员数开三列，混合宽高按列最宽和行最高对齐，整次操作可撤销', mode => {
    const nodes = groupLayoutFixture('group')
    if (mode === 'all') nodes.push(...groupLayoutFixture('other', 1800))
    useRFStore.setState({ nodes, edges: [], historyPast: [], historyFuture: [] })
    if (mode === 'all') useRFStore.getState().autoLayoutAllDagVertical()
    else useRFStore.getState().arrangeGroupChildren('group', 'grid')

    const arranged = useRFStore.getState()
    for (const group of arranged.nodes.filter(node => node.type === 'groupNode')) {
      const members = arranged.nodes.filter(node => node.parentId === group.id)
      expect(members.map(node => node.position)).toEqual([
        { x: 53, y: 20 }, { x: 313, y: 20 }, { x: 513, y: 20 },
        { x: 53, y: 240 }, { x: 313, y: 240 },
      ])
      expect(group.style).toMatchObject({ width: 656, height: 360 })
    }
    expect(arranged.historyPast).toHaveLength(1)
    arranged.undo()
    expect(useRFStore.getState().nodes.map(node => node.position)).toEqual(nodes.map(node => node.position))
    useRFStore.getState().redo()
    expect(useRFStore.getState().nodes.map(node => node.position)).toEqual(arranged.nodes.map(node => node.position))
  })

  it('局部单列排列忽略重复及组外 ID，未选成员保持绝对位置并参与组框计算', () => {
    const nodes = groupLayoutFixture('g')
    useRFStore.setState({ nodes, edges: [], historyPast: [], historyFuture: [] })
    useRFStore.getState().arrangeGroupChildren('g', 'column', ['g1', 'g1', 'missing'])
    expect(useRFStore.getState().nodes).toBe(nodes)
    expect(useRFStore.getState().historyPast).toHaveLength(0)
    useRFStore.getState().arrangeGroupChildrenByLastDirection('g', ['g1', 'g0', 'g0', 'missing'])
    const byId = new Map(useRFStore.getState().nodes.map(node => [node.id, node]))
    expect(byId.get('g0')?.position).toEqual({ x: 53, y: 20 })
    expect(byId.get('g1')?.position).toEqual({ x: 53, y: 160 })
    const last = byId.get('g4')!
    expect(getNodeAbsPosition(last, byId)).toEqual({ x: 1020, y: 145 })
    expect(byId.get('g')?.style?.width).toBe(last.position.x + 90 + 53)
    expect(useRFStore.getState().historyPast).toHaveLength(1)
  })

  it('单独收紧组框仅测量指定成员，原点移动仍补偿其他成员', () => {
    const nodes = groupLayoutFixture('g')
    useRFStore.setState({ nodes, edges: [], historyPast: [], historyFuture: [] })
    useRFStore.getState().fitGroupToChildren('g', ['g1'])
    const byId = new Map(useRFStore.getState().nodes.map(node => [node.id, node]))
    expect(byId.get('g')?.style).toMatchObject({ width: 226, height: 180 })
    expect(getNodeAbsPosition(byId.get('g0')!, byId)).toEqual({ x: 180, y: 145 })
    expect(getNodeAbsPosition(byId.get('g1')!, byId)).toEqual({ x: 390, y: 145 })
    expect(useRFStore.getState().historyPast).toHaveLength(0)
  })

  it('流程按起点分列、按层展开分支，汇合成员只排一次并补齐无起点的环', () => {
    const members = groupLayoutFixture('g').slice(1)
    const targets = [...members, { ...members[0], id: 'g5' }, { ...members[1], id: 'g6' }]
    const links = [['g0', 'g3'], ['g0', 'g2'], ['g2', 'g4'], ['g1', 'g4'], ['g0', 'g2'],
      ['g5', 'g6'], ['g6', 'g5'], ['g1', 'g1'], ['outside', 'g0']]
    const edges = links.map(([source, target], i) => ({ id: String(i), source, target }))
    const layout = planGroupLayout(targets, edges, 'flow', 20)
    expect([...layout].map(([id, rect]) => [id, rect.x, rect.y])).toEqual([
      ['g0', 20, 20], ['g2', 20, 160], ['g3', 20, 340], ['g4', 20, 520],
      ['g1', 280, 20], ['g5', 480, 20], ['g6', 480, 160],
    ])
  })
})

describe('节点编辑与运行回写', () => {
  it('首次补齐两端引用后，拖动、测量、选中和普通补丁不重建连线，断线仍清理两端', () => {
    const source = { ...regenerationFixture('image'), id: 'source' }
    const target = { ...regenerationFixture('video'), id: 'target' }
    const nodes = toReactFlowNodes({ nodes: [source, target] })
    const edge = { id: 'edge', source: source.id, target: target.id, data: { role: 'reference', order: 0 } }
    useRFStore.setState({ nodes, edges: [edge], historyPast: [], historyFuture: [] })
    const { onNodesChange, onEdgesChange, updateNodeData, patchNodeDataWithoutHistory } = useRFStore.getState()
    const maintain = vi.spyOn(canvasConnections, 'maintainCanvasNodeConnections')
    const sync = vi.spyOn(canvasConnections, 'syncCanvasNodeConnections')
    try {
      onNodesChange([{ type: 'select', id: target.id, selected: true }])
      const initial = useRFStore.getState().nodes
      expect(initial[0].data.connections).toMatchObject({ outgoing: [{ id: target.id, ...edge.data }] })
      expect(initial[1].data.connections).toMatchObject({ incoming: [{ id: source.id, ...edge.data }] })
      for (const x of [120, 140, 160]) {
        onNodesChange([{ type: 'position', id: target.id, position: { x, y: 40 }, dragging: x !== 160 }])
      }
      onNodesChange([{ type: 'dimensions', id: target.id, dimensions: { width: 280, height: 180 } }])
      onEdgesChange([{ type: 'select', id: edge.id, selected: true }])
      updateNodeData(target.id, { label: '新名称' })
      patchNodeDataWithoutHistory(target.id, { logs: ['完成'] })
      expect(maintain).toHaveBeenCalledTimes(1)
      expect(sync).toHaveBeenCalledTimes(1)
      const after = useRFStore.getState()
      expect(after.nodes[0]).toBe(initial[0])
      expect(after.nodes[1].data.connections).toBe(initial[1].data.connections)
      expect(after.nodes[1].position).toEqual({ x: 160, y: 40 })
      expect(after.edges[0].selected).toBe(true)
      expect(after.historyPast).toHaveLength(2)
      expect(after).not.toHaveProperty('connectionsUnchanged')
      after.selectAll()
      after.invertSelection()
      after.clearSelection()
      after.appendLog(target.id, '已保存')
      expect(maintain).toHaveBeenCalledTimes(1)
      expect(sync).toHaveBeenCalledTimes(1)

      onEdgesChange([{ type: 'remove', id: edge.id }])
      expect(sync).toHaveBeenCalledTimes(2)
      for (const node of useRFStore.getState().nodes) {
        expect(node.data.connections).toEqual({ incoming: [], outgoing: [] })
        expect(node.data.graphNode).toMatchObject({ connections: node.data.connections })
      }
    } finally {
      maintain.mockRestore()
      sync.mockRestore()
    }
  })

  it('节点补丁改写引用或外部替换图后，即使节点数量不变也重新校准连接', () => {
    const nodes = toReactFlowNodes({ nodes: ['a', 'b'].map(id => ({ ...regenerationFixture('image'), id })) })
    const edge = { id: 'ab', source: 'a', target: 'b', data: { role: 'image', order: 0 } }
    useRFStore.setState({ nodes, edges: [edge], historyPast: [], historyFuture: [] })
    const { onNodesChange, patchNodeDataWithoutHistory } = useRFStore.getState()
    onNodesChange([{ type: 'select', id: 'a', selected: true }])
    patchNodeDataWithoutHistory('b', { connections: { incoming: [], outgoing: [] } })
    expect(useRFStore.getState().nodes[1].data.connections).toMatchObject({ incoming: [{ id: 'a', ...edge.data }] })
    useRFStore.setState({ edges: [] })
    onNodesChange([{ type: 'select', id: 'a', selected: false }])
    expect(useRFStore.getState().nodes[1].data.connections).toEqual({ incoming: [], outgoing: [] })
  })


  it('运行收尾不写入画布，也不解除新旧任务令牌隔离', () => {
    const nodes = toReactFlowNodes({ nodes: [{ ...regenerationFixture('image'), id: 'a' }] })
    useRFStore.setState({ nodes, edges: [], historyPast: [], historyFuture: [] })
    const { beginRunToken, endRunToken, isCanceled } = useRFStore.getState()
    const oldToken = beginRunToken('a')
    const currentToken = beginRunToken('a')
    const before = useRFStore.getState()
    endRunToken('a')
    expect(useRFStore.getState()).toBe(before)
    expect(isCanceled('a', oldToken)).toBe(true)
    expect(isCanceled('a', currentToken)).toBe(false)
  })

  it('同批拖动和普通测量保留协议尺寸，手动调整只在开始时新增一次历史', () => {
    const nodes = toReactFlowNodes({ nodes: [{ ...regenerationFixture('image'), id: 'a' }] })
    useRFStore.setState({ nodes, edges: [], historyPast: [], historyFuture: [] })
    const { onNodesChange } = useRFStore.getState()
    const position = { x: 24, y: 48 }
    const dimensions = { width: 360.5, height: 250.5 }
    onNodesChange([
      { type: 'position', id: 'a', position, dragging: true },
      { type: 'dimensions', id: 'a', dimensions },
    ])
    const moved = useRFStore.getState()
    expect(moved.nodes[0].position).toEqual(position)
    expect(moved.nodes[0].measured).toEqual(dimensions)
    expect(moved.nodes[0].data.persistedSize).toEqual(nodes[0].data.persistedSize)
    expect(moved.nodes[0].dragging).toBeUndefined()
    expect(moved.historyPast).toHaveLength(1)
    onNodesChange([{ type: 'position', id: 'a', position, dragging: false }])
    onNodesChange([{ type: 'dimensions', id: 'a', dimensions, resizing: true }])
    const finalSize = { width: 420.5, height: 310.5 }
    onNodesChange([{ type: 'dimensions', id: 'a', dimensions: finalSize, resizing: false }])
    expect(useRFStore.getState().nodes[0].data.persistedSize).toEqual(finalSize)
    expect(useRFStore.getState().historyPast).toHaveLength(2)
  })

  it('相同值不触发历史或延迟保存，新增值为 undefined 的字段仍算一次编辑', () => {
    const nodes = toReactFlowNodes({ nodes: [{ ...regenerationFixture('image'), id: 'a' }] })
    useRFStore.setState({ nodes, edges: [], historyPast: [], historyFuture: [], deferredGraphEdit: 0 })
    const { updateNodeData, patchNodeDataWithoutHistory } = useRFStore.getState()
    updateNodeData('a', { kind: 'image' }, { deferAutoSave: true })
    updateNodeData('missing', { label: '忽略' })
    patchNodeDataWithoutHistory('a', { kind: 'image' })
    expect(useRFStore.getState().nodes).toBe(nodes)
    expect(useRFStore.getState().historyPast).toHaveLength(0)
    expect(useRFStore.getState().deferredGraphEdit).toBe(0)
    updateNodeData('a', { lastError: undefined }, { deferAutoSave: true })
    expect(Object.prototype.hasOwnProperty.call(useRFStore.getState().nodes[0].data, 'lastError')).toBe(true)
    expect(useRFStore.getState().historyPast).toHaveLength(1)
    expect(useRFStore.getState().deferredGraphEdit).toBe(1)
  })

  it('运行回写和保留历史的编辑同步正文，保留重做分支与其他节点引用', () => {
    const nodes = toReactFlowNodes({ nodes: ['a', 'b'].map(id => ({ ...regenerationFixture('text'), id })) })
    const historyFuture = [{ nodes, edges: [] }]
    useRFStore.setState({ nodes, edges: [], historyPast: [], historyFuture })
    const { patchNodeDataWithoutHistory, updateNodeData } = useRFStore.getState()
    patchNodeDataWithoutHistory('a', { prompt: '回写' })
    expect(useRFStore.getState().nodes[0].data).toMatchObject({ prompt: '回写', inputs: { prompt: '回写' } })
    updateNodeData('a', { inputs: { prompt: '编辑' } }, { preserveHistory: true })
    const state = useRFStore.getState()
    expect(state.nodes[0].data).toMatchObject({ prompt: '编辑', inputs: { prompt: '编辑' } })
    expect(state.nodes[1]).toBe(nodes[1])
    expect(state.historyPast).toHaveLength(0)
    expect(state.historyFuture).toBe(historyFuture)
  })

  it('连续编辑仅保留最近 50 次，撤销后再编辑清除重做分支', () => {
    const nodes = toReactFlowNodes({ nodes: [{ ...regenerationFixture('text'), id: 'a' }] })
    useRFStore.setState({ nodes, edges: [], historyPast: [], historyFuture: [] })
    const { updateNodeLabel, undo, redo } = useRFStore.getState()
    for (let i = 1; i <= 52; i++) updateNodeLabel('a', String(i))
    expect(useRFStore.getState().historyPast).toHaveLength(50)
    for (let i = 0; i <= 50; i++) undo()
    expect(useRFStore.getState().nodes[0].data.label).toBe('2')
    expect(useRFStore.getState().historyFuture).toHaveLength(50)
    redo()
    expect(useRFStore.getState().nodes[0].data.label).toBe('3')
    updateNodeLabel('a', '新分支')
    expect(useRFStore.getState().historyFuture).toHaveLength(0)
  })
})

describe('框选打组', () => {
  it('仅在框选松手时将完整成员收束到单组，部分成员与混选保留原选区', () => {
    const group: Node = { id: 'g', type: 'groupNode', position: { x: 10, y: 20 }, data: {} }
    const cards: Node[] = ['a', 'b', 'c'].map(id => ({
      id, parentId: 'g', type: 'taskNode', position: { x: 20, y: 20 }, data: {}, selected: true,
    }))
    const outside = { ...cards[0], id: 'outside', parentId: undefined }
    const all = [group, ...cards]
    expect(getCanvasSelection(all).singleGroupId).toBeNull()
    expect(getMarqueeTarget(all)).toBe('g')
    expect(getMarqueeTarget([...all, outside])).toBeNull()
    expect(getMarqueeTarget(cards)).toBeNull()
    expect(getMarqueeTarget([group, cards[0], cards[1], { ...cards[2], selected: false }])).toBeNull()
    expect(getMarqueeTarget([group, cards[0]])).toBe('a')
    expect(getMarqueeTarget([{ ...group, selected: true }, ...cards])).toBe('g')
  })

  it('混选只给组外节点补留白，多组保留已有大组框且不能打组', () => {
    const group: Node = { id: 'g', type: 'groupNode', width: 800, height: 600, position: { x: 10, y: 20 }, data: {}, selected: true }
    const outside: Node = { id: 'a', type: 'taskNode', width: 300, height: 200, position: { x: 950, y: 80 }, data: {}, selected: true }
    expect(getSelectionLayout([group, outside])).toMatchObject({
      slot: 'nodes', canGroup: false, frame: { x: 10, y: 20, w: 1293, h: 600 },
    })
    expect(getSelectionLayout([group, { ...outside, type: 'groupNode' }])).toMatchObject({
      slot: 'groups', canGroup: false, frame: { x: 10, y: 20, w: 1240, h: 600 },
    })
  })

  it('真实打组经序列化保留跨组连线、相对坐标和组根约束，拒绝二层分组并可解组', () => {
    useCanvasModelCatalogStore.setState({ templates: { templates: { group: { group_data: {
      id: '', name: '', position: { x: null, y: null }, size: { width: null, height: null },
      node_type: 'group', kind: 'group', source: '', version: 0,
    }, nodes: [] } } } as unknown as CanvasNodeTemplatesData })
    const a: GraphNode = { ...regenerationFixture('text'), id: 'a', position: { x: 100, y: 100 },
      connections: { incoming: [{ id: 'outside', role: 'prompt', order: 0 }], outgoing: [] } }
    const b: GraphNode = { ...regenerationFixture('text'), id: 'b', position: { x: 400, y: 100 } }
    const outside: GraphNode = { ...regenerationFixture('text'), id: 'outside', position: { x: -1000, y: 100 },
      connections: { incoming: [], outgoing: [{ id: 'a', role: 'prompt', order: 0 }] } }
    const graph = { nodes: [outside, a, b] }
    const edges = toReactFlowEdges(graph)
    useRFStore.setState({ nodes: toReactFlowNodes(graph), edges, nextGroupId: 1, historyPast: [], historyFuture: [] })
    const groupId = useRFStore.getState().createGroupForNodeIds(['a', 'b'])!
    expect(groupId).toBeTruthy()
    const state = useRFStore.getState()
    const grouped = fromReactFlowGraph({ graphId: 'group-test', name: '分组测试',
      viewport: { x: 0, y: 0, zoom: 1 }, nodes: state.nodes, edges: state.edges })
    const group = grouped.nodes.find(node => node.id === groupId)!
    expect(group).not.toHaveProperty('group_id')
    expect(validateCanvasGraph({ ...grouped, nodes: grouped.nodes.map(node => node.id === groupId ? { ...node, group_id: null } : node) }))
      .toContain(`组节点不能有 group_id：${groupId}`)
    for (const original of [a, b]) {
      expect(grouped.nodes.find(node => node.id === original.id)).toMatchObject({ group_id: groupId,
        position: { x: original.position.x - group.position.x, y: original.position.y - group.position.y } })
    }
    expect(grouped.nodes.find(node => node.id === outside.id)).toMatchObject({ group_id: null, position: outside.position })
    expect(grouped.nodes.find(node => node.id === 'a')?.connections).toEqual(a.connections)
    expect(grouped.nodes.find(node => node.id === 'outside')?.connections).toEqual(outside.connections)
    expect(state.edges).toEqual(edges)
    expect(toReactFlowEdges(grouped)[0]).toMatchObject({ source: 'outside', target: 'a' })
    expect(validateCanvasGraph(grouped)).toEqual([])
    expect(state.historyPast).toHaveLength(1)

    // 真实打组入口拒绝已入组成员，不能新增组或写入撤销历史。
    expect(useRFStore.getState().createGroupForNodeIds(['a', 'b'])).toBeNull()
    expect(useRFStore.getState().nodes).toEqual(state.nodes)
    expect(useRFStore.getState().historyPast).toEqual(state.historyPast)

    // 同一真实建组结果分别验证图层解组和用户解组，坐标均恢复到建组前。
    const ungrouped = ungroupGraphNode(grouped, groupId)
    useRFStore.getState().ungroupGroupNode(groupId)
    const current = useRFStore.getState()
    expect(current.nodes.some(node => node.selected)).toBe(false)
    const saved = fromReactFlowGraph({ graphId: 'group-test', name: '分组测试',
      viewport: { x: 0, y: 0, zoom: 1 }, nodes: current.nodes, edges: current.edges })
    for (const result of [ungrouped, saved]) {
      expect(result.nodes.some(node => node.id === groupId)).toBe(false)
      for (const original of graph.nodes) {
        expect(result.nodes.find(node => node.id === original.id)).toMatchObject({ group_id: null,
          position: original.position, connections: original.connections })
      }
      expect(validateCanvasGraph(result)).toEqual([])
    }
    expect(removeGraphNode(saved, 'a').nodes.find(node => node.id === 'outside')?.connections.outgoing).toEqual([])
  })

  it('未选节点位于组框内时只让已选节点入组，并保留所有原节点位置与连线', () => {
    useCanvasModelCatalogStore.setState({ templates: { templates: { group: { group_data: { id: '', name: '', position: { x: null, y: null }, size: { width: null, height: null }, node_type: 'group', kind: 'group', source: '', version: 0 }, nodes: [] } } } as unknown as CanvasNodeTemplatesData })
    const nodes: Node[] = [
      { id: 'a', type: 'taskNode', position: { x: 100, y: 100 }, style: { width: 100, height: 100 }, data: { connections: { incoming: [], outgoing: [] } }, selected: true },
      { id: 'outside', type: 'taskNode', position: { x: 250, y: 120 }, style: { width: 100, height: 100 }, data: { connections: { incoming: [], outgoing: [] } }, selected: false },
      { id: 'b', type: 'taskNode', position: { x: 400, y: 100 }, style: { width: 100, height: 100 }, data: { connections: { incoming: [], outgoing: [] } }, selected: true },
    ]
    const edges: Edge[] = [{ id: 'a-b', source: 'a', target: 'b', data: { role: '', order: null } }]
    useRFStore.setState({ nodes, edges, nextGroupId: 1, historyPast: [], historyFuture: [] })

    useRFStore.getState().addGroupForSelection()

    const state = useRFStore.getState()
    const group = state.nodes.find(node => node.type === 'groupNode')
    expect(group).toBeDefined()
    expect(group?.data).toMatchObject({ source: '', version: 0 })
    expect(group?.data.graphNode).not.toHaveProperty('group_id')
    expect(group?.data).not.toHaveProperty('ui')
    expect(group?.position).toEqual({ x: 47, y: 80 })
    const byId = new Map(state.nodes.map(node => [node.id, node]))
    for (const original of nodes) {
      const current = byId.get(original.id)!
      expect(getNodeAbsPosition(current, byId)).toEqual(original.position)
      expect(current.parentId).toBe(original.selected ? group?.id : undefined)
    }
    expect(state.edges).toEqual(edges)
    expect(state.historyPast).toHaveLength(1)

    useRFStore.getState().undo()
    expect(useRFStore.getState().nodes.map(node => node.id)).toEqual(nodes.map(node => node.id))
  })

  it('组壳和两张独立卡混选时不能部分打组，改选普通节点后打组只选中新组', () => {
    useCanvasModelCatalogStore.setState({ templates: structuredClone(templateSample.data) as unknown as CanvasNodeTemplatesData })
    const nodes: Node[] = ['group', 'a', 'b'].map((id, index) => ({
      id, type: index ? 'taskNode' : 'groupNode', selected: true, position: { x: index * 500, y: 0 },
      data: { connections: { incoming: [], outgoing: [] } },
    }))
    const edges = [{ id: 'a-b', source: 'a', target: 'b', selected: true, data: { role: '', order: null } }]
    useRFStore.setState({ nodes, edges, historyPast: [], historyFuture: [] })
    useRFStore.getState().addGroupForSelection()
    expect(useRFStore.getState().historyPast).toHaveLength(0)
    expect(useRFStore.getState().nodes).toBe(nodes)
    useRFStore.getState().onNodesChange([{ type: 'select', id: 'group', selected: false }])
    useRFStore.getState().addGroupForSelection()
    const state = useRFStore.getState()
    expect(state.nodes.filter(node => node.selected)).toMatchObject([{ type: 'groupNode' }])
    expect(state.edges).toEqual([{ ...edges[0], selected: false }])
  })

  it('两种打组入口都按框选实测尺寸创建组框，并包住左右加号热区', () => {
    useCanvasModelCatalogStore.setState({ templates: { templates: { group: { group_data: {
      id: '', name: '', position: { x: null, y: null }, size: { width: null, height: null },
      node_type: 'group', kind: 'group', source: '', version: 0,
    }, nodes: [] } } } as unknown as CanvasNodeTemplatesData })
    const nodes: Node[] = [
      { id: 'portrait', type: 'taskNode', position: { x: 100, y: 100 }, selected: true,
        measured: { width: 320, height: 600 }, data: { kind: 'image', persistedSize: { width: 320, height: 208 },
          content: { selected_result_id: 'result', results: [{ id: 'result', media_type: 'image', width: null, height: null }] },
          connections: { incoming: [], outgoing: [] } } },
      { id: 'text', type: 'taskNode', position: { x: 500, y: 100 }, selected: true,
        measured: { width: 200, height: 160 }, data: { kind: 'text', connections: { incoming: [], outgoing: [] } } },
    ]

    for (const create of ['selection', 'nodeIds'] as const) {
      useRFStore.setState({ nodes, edges: [], nextGroupId: 1, historyPast: [], historyFuture: [] })
      if (create === 'selection') useRFStore.getState().addGroupForSelection()
      else useRFStore.getState().createGroupForNodeIds(['portrait', 'text'])
      const group = useRFStore.getState().nodes.find(node => node.type === 'groupNode')!
      expect(group.selected).toBe(create === 'selection')
      expect(useRFStore.getState().historyPast).toHaveLength(1)
      expect(group.style).toMatchObject({ width: 706, height: 640 })
      expect(group.data.graphNode).toMatchObject({ size: { width: 706, height: 640 } })
      // 加号中心外移 20px、热区半宽 13px；组边界与完整按钮之间仍保留 20px。
      expect(100 - 20 - 13 - group.position.x).toBe(20)
      expect(group.position.x + Number(group.style?.width) - (700 + 20 + 13)).toBe(20)
    }
  })

  it('竖图使用当前结果比例建组，加载旧短组及切换结果时补足边界，保留足够大组框的手动留白', () => {
    useCanvasModelCatalogStore.setState({ templates: { templates: { group: { group_data: {
      id: '', name: '', position: { x: null, y: null }, size: { width: null, height: null },
      node_type: 'group', kind: 'group', source: '', version: 0,
    }, nodes: [] } } } as unknown as CanvasNodeTemplatesData })
    // 竖图内容高为 460 × √2，另加标题与边框 30、上下组内间距各 20。
    const portrait = { id: 'portrait', media_type: 'image', width: 400, height: 800 }
    const wide = { id: 'wide', media_type: 'image', width: 800, height: 400 }
    const image: Node = { id: 'image', type: 'taskNode', position: { x: 100, y: 100 }, selected: true,
      data: { kind: 'image', persistedSize: { width: 320, height: 208 },
        content: { selected_result_id: portrait.id, results: [portrait, wide] }, connections: { incoming: [], outgoing: [] } } }
    const text: Node = { id: 'text', type: 'taskNode', position: { x: 500, y: 100 }, selected: true,
      data: { kind: 'text', persistedSize: { width: 200, height: 160 }, connections: { incoming: [], outgoing: [] } } }
    useRFStore.setState({ nodes: [image, text], edges: [], nextGroupId: 1, historyPast: [], historyFuture: [] })
    useRFStore.getState().addGroupForSelection()
    const created = useRFStore.getState().nodes
    const group = created.find(node => node.type === 'groupNode')!
    expect(Number(group.style?.height)).toBeCloseTo(460 * Math.SQRT2 + 30 + 2 * 20)

    const shortGroup = { ...group, style: { ...group.style, height: 300 } }
    useRFStore.getState().load({ nodes: created.map(node => node.id === group.id ? shortGroup : node), edges: [] },
      { layout: 'preserve', history: 'preserve' })
    expect(Number(useRFStore.getState().nodes.find(node => node.id === group.id)?.style?.height)).toBeCloseTo(460 * Math.SQRT2 + 30 + 2 * 20)

    const wideImage = { ...created.find(node => node.id === image.id)!, data: { ...image.data,
      content: { selected_result_id: wide.id, results: [portrait, wide] } } }
    useRFStore.getState().load({ nodes: [shortGroup, wideImage, created.find(node => node.id === text.id)!], edges: [] },
      { layout: 'preserve', history: 'preserve' })
    useRFStore.getState().updateNodeData(image.id, { content: { selected_result_id: portrait.id, results: [portrait, wide] } })
    expect(Number(useRFStore.getState().nodes.find(node => node.id === group.id)?.style?.height)).toBeCloseTo(460 * Math.SQRT2 + 30 + 2 * 20)

    // 在当前内容所需组高之外增加手动留白，避免固定高度随媒体展示宽度变化而不再足够。
    const manualHeight = Number(group.style?.height) + 200
    useRFStore.getState().load({ nodes: [{ ...group, style: { ...group.style, height: manualHeight } }, ...created.filter(node => node.id !== group.id)], edges: [] },
      { layout: 'preserve', history: 'preserve' })
    expect(useRFStore.getState().nodes.find(node => node.id === group.id)?.style?.height).toBe(manualHeight)
  })

  it('完整结果回写为竖图时只扩张所属组框', () => {
    const connections = { incoming: [], outgoing: [] }
    const group: GraphNode = { id: 'group-result', version: 0, node_type: 'group', kind: 'group', source: '', name: '组',
      position: { x: 100, y: 100 }, size: { width: 800, height: 400 }, status: {}, connections,
      inputs: {}, content: { selected_result_id: null, results: [] } }
    const image: GraphNode = { id: 'image-result', version: 0, node_type: 'task', kind: 'image', source: 'upload', name: '图片', group_id: group.id,
      position: { x: 20, y: 20 }, size: { width: 320, height: 208 }, status: { state: 'idle', job_id: null, error: null }, connections,
      inputs: {}, content: { selected_result_id: 'wide', results: [{ id: 'wide', media_type: 'image', width: 800, height: 400 }] } }
    const second: GraphNode = { ...image, id: 'other-result', position: { x: 400, y: 20 } }
    useRFStore.setState({ nodes: toReactFlowNodes({ nodes: [group, image, second] }), edges: [], historyPast: [], historyFuture: [] })
    const before = new Map(useRFStore.getState().nodes.map(node => [node.id, node]))
    const previousPosition = getNodeAbsPosition(before.get(image.id)!, before)
    useRFStore.getState().replaceNodeFromServer({ ...image,
      content: { selected_result_id: 'portrait', results: [{ id: 'portrait', media_type: 'image', width: 400, height: 800 }] } })
    const after = new Map(useRFStore.getState().nodes.map(node => [node.id, node]))
    expect(Number(after.get(group.id)?.style?.height)).toBeCloseTo(460 * Math.SQRT2 + 30 + 2 * 20)
    expect(getNodeAbsPosition(after.get(image.id)!, after)).toEqual(previousPosition)
  })

  it('单组整理按成员相对外框计算最小组框，并保留成员绝对位置', () => {
    const connections = { incoming: [], outgoing: [] }
    const nodes: Node[] = [
      { id: 'group', type: 'groupNode', position: { x: 200, y: 300 }, style: { width: 400, height: 250 }, data: { connections } },
      { id: 'a', type: 'taskNode', parentId: 'group', position: { x: 30, y: 40 }, style: { width: 40, height: 20 }, data: { kind: 'text', connections } },
      { id: 'b', type: 'taskNode', parentId: 'group', position: { x: 100, y: 70 }, style: { width: 20, height: 30 }, data: { kind: 'text', connections } },
    ]
    useRFStore.setState({ nodes, edges: [], historyPast: [], historyFuture: [] })

    useRFStore.getState().fitGroupToChildren('group')

    const byId = new Map(useRFStore.getState().nodes.map((node) => [node.id, node]))
    expect(byId.get('group')).toMatchObject({ position: { x: 177, y: 320 }, style: { width: 196, height: 100 } })
    expect(getNodeAbsPosition(byId.get('a')!, byId)).toEqual({ x: 230, y: 340 })
    expect(getNodeAbsPosition(byId.get('b')!, byId)).toEqual({ x: 300, y: 370 })
  })
})

describe('视口中央创建', () => {
  it('请求居中的节点以可见中心为锚点，避让重叠并排除聊天面板', () => {
    const host = document.createElement('div')
    const viewport = document.createElement('div')
    host.className = 'react-flow'
    viewport.className = 'react-flow__viewport'
    viewport.style.transform = 'matrix(2, 0, 0, 2, -200, -100)'
    host.append(viewport)
    document.body.append(host)
    Object.defineProperty(host, 'getBoundingClientRect', { value: () => ({ left: 0, top: 0, right: 1000, bottom: 800, width: 1000, height: 800 }) })
    useRFStore.setState({ nodes: [{ id: 'existing', type: 'ioNode', selected: true, position: { x: 240, y: 190 }, style: { width: 220, height: 120 }, data: { connections: { incoming: [], outgoing: [] } } }], edges: [] })

    useCanvasModelCatalogStore.setState({ config: { node_types: [] } as unknown as NonNullable<typeof originalCatalog.config>,
      response: { data: { models: [] } } as unknown as NonNullable<typeof originalCatalog.response>,
      templates: { templates: { text: { nodes: [{ id: '', version: 0, node_type: 'task', kind: 'text', name: '', group_id: null,
        position: { x: null, y: null }, size: { width: null, height: null }, status: {}, inputs: {},
        connections: { incoming: [], outgoing: [] }, content: { selected_result_id: '', results: [] } }] } } } as unknown as CanvasNodeTemplatesData })
    try {
      useRFStore.getState().addNode('taskNode', '新节点', { kind: 'text', centerInViewport: true })
      const created = useRFStore.getState().nodes.find(node => node.id !== 'existing')
      expect(created?.position).toEqual({ x: 120, y: 342 })
      expect(created?.data).not.toHaveProperty('centerInViewport')
      expect(useRFStore.getState().nodes.filter(node => node.selected).map(node => node.id)).toEqual([created?.id])
      expect(useRFStore.getState().nodes.at(-1)?.id).toBe(created?.id)

      const chat = document.createElement('div')
      chat.className = 'tc-ai-chat--expanded'
      Object.defineProperty(chat, 'getBoundingClientRect', { value: () => ({ left: 0, top: 0, right: 400, bottom: 800, width: 400, height: 800 }) })
      document.body.append(chat)
      try {
        useRFStore.getState().addNode('taskNode', '抽屉展开的新节点', { kind: 'text', centerInViewport: true })
        expect(useRFStore.getState().nodes.at(-1)?.position).toEqual({ x: 220, y: -202 })
        expect(useRFStore.getState().nodes.filter(node => node.selected).map(node => node.id)).toEqual([useRFStore.getState().nodes.at(-1)?.id])
      } finally {
        chat.remove()
      }
    } finally {
      host.remove()
    }
  })
})

describe('手动解组清空选区', () => {
  it('只解开目标组并清空选区，保留另一组，撤销和重做均只需一步', () => {
    const nodes: Node[] = ['first', 'second'].flatMap((id, i) => [
      { id, type: 'groupNode', position: { x: 100 + i * 500, y: 100 }, data: { connections: { incoming: [], outgoing: [] } }, selected: true },
      ...['a', 'b'].map((suffix, j) => ({
        id: id + suffix, parentId: id, type: 'taskNode', position: { x: 20 + j * 200, y: 30 },
        data: { connections: { incoming: [], outgoing: [] } }, selected: j === 0,
      })),
    ])
    nodes.push({ id: 'outside', type: 'taskNode', position: { x: 0, y: 0 }, data: { connections: { incoming: [], outgoing: [] } }, selected: true })
    const edges = [{ id: 'cross', source: 'firsta', target: 'secondb', selected: true, data: { role: '', order: null } }]
    const before = syncCanvasNodeConnections(nodes, edges)
    useRFStore.setState({ nodes: before, edges, historyPast: [], historyFuture: [] })
    useRFStore.getState().ungroupGroupNode('first')
    const after = useRFStore.getState()
    expect(after.historyPast).toHaveLength(1)
    expect(after.nodes).toHaveLength(6)
    expect(after.nodes.some(node => node.selected)).toBe(false)
    expect(after.nodes.find(node => node.id === 'firstb')?.position).toEqual({ x: 320, y: 130 })
    expect(after.nodes.find(node => node.id === 'secondb')?.parentId).toBe('second')
    expect(after.edges).toEqual([{ ...edges[0], selected: false }])
    after.removeSelected()
    expect(useRFStore.getState().historyPast).toHaveLength(1)
    after.undo()
    expect(useRFStore.getState().nodes).toEqual(before)
    expect(useRFStore.getState().edges).toEqual(edges)
    useRFStore.getState().redo()
    expect(useRFStore.getState().nodes).toEqual(after.nodes)
    expect(useRFStore.getState().edges).toEqual(after.edges)
  })
})

describe('单节点组自动解组', () => {
  it('删除组内节点后保留剩余节点绝对位置和有效连线，撤销一次恢复原组', () => {
    const nodes: Node[] = [
      { id: 'group', type: 'groupNode', position: { x: 100, y: 100 }, style: { width: 400, height: 200 }, data: { connections: { incoming: [], outgoing: [] } } },
      { id: 'a', type: 'taskNode', parentId: 'group', position: { x: 20, y: 30 }, data: { connections: { incoming: [], outgoing: [] } }, selected: false },
      { id: 'b', type: 'taskNode', parentId: 'group', position: { x: 200, y: 30 }, data: { connections: { incoming: [], outgoing: [] } } },
      { id: 'outside', type: 'taskNode', position: { x: 600, y: 100 }, data: { connections: { incoming: [], outgoing: [] } } },
    ]
    const edges: Edge[] = [
      { id: 'a-outside', source: 'a', target: 'outside', data: { role: '', order: null } },
      { id: 'group-b', source: 'group', target: 'b', data: { role: '', order: null } },
    ]
    // 模拟真实图提交后的双向引用，不能用空 connections 配有边的快照测试撤销。
    const connectedNodes = syncCanvasNodeConnections(nodes, edges)
    useRFStore.setState({ nodes: connectedNodes, edges, historyPast: [], historyFuture: [] })

    useRFStore.getState().deleteNode('b')

    const state = useRFStore.getState()
    expect(state.nodes.map(node => node.id)).toEqual(['a', 'outside'])
    expect(state.nodes[0]).toMatchObject({ parentId: undefined, position: { x: 120, y: 130 }, selected: false })
    expect(state.edges.map(edge => edge.id)).toEqual(['a-outside'])
    expect(state.historyPast).toHaveLength(1)

    useRFStore.getState().undo()
    expect(useRFStore.getState().nodes).toEqual(connectedNodes)
    expect(useRFStore.getState().edges).toEqual(edges)
    useRFStore.getState().redo()
    expect(useRFStore.getState().nodes).toEqual(state.nodes)
    expect(useRFStore.getState().edges).toEqual(state.edges)
    useRFStore.getState().undo()
    expect(useRFStore.getState().nodes).toEqual(connectedNodes)
    expect(useRFStore.getState().edges).toEqual(edges)
  })

  it('批量删除组内所有节点时同时移除空组', () => {
    const nodes: Node[] = [
      { id: 'group', type: 'groupNode', position: { x: 100, y: 100 }, data: { connections: { incoming: [], outgoing: [] } } },
      { id: 'a', type: 'taskNode', parentId: 'group', position: { x: 20, y: 30 }, data: { connections: { incoming: [], outgoing: [] } }, selected: true },
      { id: 'b', type: 'taskNode', parentId: 'group', position: { x: 200, y: 30 }, data: { connections: { incoming: [], outgoing: [] } }, selected: true },
    ]
    useRFStore.setState({ nodes, edges: [], historyPast: [], historyFuture: [] })

    useRFStore.getState().removeSelected()

    expect(useRFStore.getState().nodes).toEqual([])
    expect(useRFStore.getState().historyPast).toHaveLength(1)
    useRFStore.getState().undo()
    expect(useRFStore.getState().nodes).toEqual(syncCanvasNodeConnections(nodes, []))
  })

  it('拖出一个子节点后解散原组，两个节点均保持画布坐标', () => {
    const nodes: Node[] = [
      { id: 'group', type: 'groupNode', position: { x: 100, y: 100 }, style: { width: 400, height: 200 }, data: { connections: { incoming: [], outgoing: [] } } },
      { id: 'a', type: 'taskNode', parentId: 'group', position: { x: 20, y: 30 }, data: { connections: { incoming: [], outgoing: [] } } },
      { id: 'b', type: 'taskNode', parentId: 'group', position: { x: 200, y: 30 }, data: { connections: { incoming: [], outgoing: [] } } },
    ]
    useRFStore.setState({ nodes, edges: [], historyPast: [], historyFuture: [] })

    useRFStore.getState().onNodesChange([{ id: 'b', type: 'position', position: { x: 450, y: 30 }, dragging: true }])
    useRFStore.getState().onNodesChange([{ id: 'b', type: 'position', position: { x: 450, y: 30 }, dragging: false }])

    const state = useRFStore.getState()
    expect(state.nodes.map(node => node.id)).toEqual(['a', 'b'])
    expect(state.nodes.find(node => node.id === 'a')).toMatchObject({ parentId: undefined, position: { x: 120, y: 130 } })
    expect(state.nodes.find(node => node.id === 'b')).toMatchObject({ parentId: undefined, position: { x: 550, y: 130 } })
    expect(state.historyPast).toHaveLength(1)
    useRFStore.getState().undo()
    expect(useRFStore.getState().nodes).toEqual(syncCanvasNodeConnections(nodes, []))
  })

  it.each([
    ['仍有 20px 重叠', 380, false, 'group-a'],
    ['边缘恰好接触', 400, false, undefined],
    ['左边缘接触且协议尺寸更宽', -200, false, undefined],
    ['仍与原组重叠但中心进入目标组', 380, true, 'group-a'],
    ['完全离开原组并进入目标组', 400, true, 'group-b'],
  ] as const)('%s 时按完整可见外框决定组归属', (_label, relativeX, hasTarget, expectedParent) => {
    const connections = { incoming: [], outgoing: [] }
    const nodes: Node[] = [
      { id: 'group-a', type: 'groupNode', position: { x: 100, y: 100 }, style: { width: 400, height: 300 }, data: { connections } },
      { id: 'a', type: 'taskNode', parentId: 'group-a', position: { x: 20, y: 30 }, measured: { width: 100, height: 100 }, data: { kind: 'entity', persistedSize: { width: 100, height: 100 }, connections } },
      { id: 'b', type: 'taskNode', parentId: 'group-a', position: { x: 180, y: 30 }, measured: { width: 100, height: 100 }, data: { kind: 'entity', persistedSize: { width: 100, height: 100 }, connections } },
      { id: 'moving', type: 'taskNode', parentId: 'group-a', position: { x: 180, y: 30 }, measured: { width: 200, height: 100 }, data: { kind: 'entity', persistedSize: { width: relativeX < 0 ? 500 : 100, height: 100 }, connections } },
      ...(hasTarget ? [
        { id: 'group-b', type: 'groupNode', position: { x: 450, y: 100 }, style: { width: 400, height: 300 }, data: { connections } },
        { id: 'c', type: 'taskNode', parentId: 'group-b', position: { x: 20, y: 30 }, measured: { width: 100, height: 100 }, data: { kind: 'entity', persistedSize: { width: 100, height: 100 }, connections } },
        { id: 'd', type: 'taskNode', parentId: 'group-b', position: { x: 180, y: 30 }, measured: { width: 100, height: 100 }, data: { kind: 'entity', persistedSize: { width: 100, height: 100 }, connections } },
      ] as Node[] : []),
    ]
    useRFStore.setState({ nodes, edges: [], historyPast: [], historyFuture: [] })

    useRFStore.getState().onNodesChange([{ id: 'moving', type: 'position', position: { x: relativeX, y: 30 }, dragging: true }])
    useRFStore.getState().onNodesChange([{ id: 'moving', type: 'position', position: { x: relativeX, y: 30 }, dragging: false }])

    const byId = new Map(useRFStore.getState().nodes.map(node => [node.id, node]))
    expect(byId.get('moving')?.parentId).toBe(expectedParent)
    expect(getNodeAbsPosition(byId.get('moving')!, byId).x).toBe(100 + relativeX)
    expect(byId.has('group-a')).toBe(true)
  })

  it.each(['all', 'grid', 'column', 'flow', 'fit'] as const)('%s 整理按实测外框包住横竖图，保存时不改写成员协议尺寸', mode => {
    const connections = { incoming: [], outgoing: [] }
    const group = groupDataToGraphNode({ id: 'group', version: 0, node_type: 'group', kind: 'group', source: '', name: '组',
      position: { x: 100, y: 100 }, size: { width: 1100, height: 1000 } })
    // 沿用已有上传样例的可空资源尺寸；浏览器实测尺寸只参与布局，不补进结果。
    const portrait: GraphNode = { id: 'portrait', version: 0, node_type: 'task', kind: 'image', source: 'upload', name: '竖图', group_id: group.id,
      position: { x: 20, y: 20 }, size: { width: 320, height: 208 }, status: { state: 'idle', job_id: null, error: null }, connections,
      inputs: {}, content: { selected_result_id: 'result', results: [{ id: 'result', media_type: 'image', width: null, height: null }] } }
    const nodes = toReactFlowNodes({ nodes: [group, portrait,
      { ...portrait, id: 'wide', name: '横图', position: { x: 600, y: 20 } },
      { ...portrait, id: 'bottom-left', position: { x: 20, y: 1000 } },
      { ...portrait, id: 'bottom-right', position: { x: 600, y: 1000 } },
    ] }).map(node => node.type === 'groupNode'
      ? { ...node, measured: { width: 1100, height: 1000 } }
      : { ...node, measured: { width: 460, height: node.id === 'portrait' ? 840 : 460 } })
    useRFStore.setState({ nodes, edges: [], historyPast: [], historyFuture: [] })

    if (mode === 'all') useRFStore.getState().autoLayoutAllDagVertical()
    else if (mode === 'fit') useRFStore.getState().fitGroupToChildren(group.id)
    else useRFStore.getState().arrangeGroupChildren(group.id, mode)

    const arranged = useRFStore.getState().nodes
    const frame = arranged.find(node => node.id === group.id)!
    const first = arranged.find(node => node.id === portrait.id)!
    const right = arranged.find(node => node.id === 'wide')!
    if (mode === 'all' || mode === 'grid') {
      const below = arranged.find(node => node.id === 'bottom-left')!
      expect(right.position.x - first.position.x - first.measured!.width!).toBe(80)
      expect(below.position.y - first.position.y - first.measured!.height!).toBe(80)
    } else if (mode === 'column') {
      expect(right.position.y - first.position.y - first.measured!.height!).toBe(80)
    } else if (mode === 'flow') {
      // 无连线的流程排列按原横向位置排独立列，不沿用宫格成员顺序。
      const columns = arranged.filter(node => node.parentId === group.id).sort((a, b) => a.position.x - b.position.x)
      for (let index = 1; index < columns.length; index += 1) {
        expect(columns[index].position.x - columns[index - 1].position.x - columns[index - 1].measured!.width!).toBe(80)
      }
    }
    for (const child of arranged.filter(node => node.parentId === group.id)) {
      expect(child.position.x).toBeGreaterThanOrEqual(20)
      expect(child.position.y).toBeGreaterThanOrEqual(20)
      expect(Number(frame.style?.width)).toBeGreaterThanOrEqual(child.position.x + child.measured!.width! + 20)
      expect(Number(frame.style?.height)).toBeGreaterThanOrEqual(child.position.y + child.measured!.height! + 20)
    }
    const saved = fromReactFlowGraph({ nodes: arranged, edges: [], graphId: 'graph', name: '画布', viewport: { x: 0, y: 0, zoom: 1 } })
    expect(saved.nodes.find(node => node.id === group.id)?.size).toEqual({ width: frame.style?.width, height: frame.style?.height })
    expect(saved.nodes.find(node => node.id === portrait.id)?.size).toEqual(portrait.size)
    expect(saved.nodes.find(node => node.id === portrait.id)?.content).toEqual(portrait.content)
    if (mode === 'all') expect(useRFStore.getState().historyPast).toHaveLength(1)
  })

  it('拖出一个成员后按剩余竖图的可见高度收紧组框', () => {
    const connections = { incoming: [], outgoing: [] }
    const group: GraphNode = { id: 'group', version: 0, node_type: 'group', kind: 'group', source: '', name: '组',
      position: { x: 100, y: 100 }, size: { width: 900, height: 700 }, status: {}, connections,
      inputs: {}, content: { selected_result_id: null, results: [] } }
    const portrait: GraphNode = { id: 'portrait', version: 0, node_type: 'task', kind: 'image', source: 'upload', name: '竖图', group_id: group.id,
      position: { x: 20, y: 20 }, size: { width: 320, height: 208 }, status: { state: 'idle', job_id: null, error: null }, connections,
      inputs: {}, content: { selected_result_id: 'result', results: [{ id: 'result', media_type: 'image', width: null, height: null }] } }
    const nodes = toReactFlowNodes({ nodes: [group, portrait,
      { ...portrait, id: 'wide', name: '横图', position: { x: 400, y: 20 } },
      { ...portrait, id: 'moving', name: '移出', position: { x: 20, y: 400 } },
    ] }).map(node => node.type === 'groupNode' ? node : { ...node, measured: { width: 320, height: node.id === 'portrait' ? 600 : 200 } })
    useRFStore.setState({ nodes, edges: [], historyPast: [], historyFuture: [] })

    useRFStore.getState().onNodesChange([{ id: 'moving', type: 'position', position: { x: 1200, y: 20 }, dragging: true }])
    useRFStore.getState().onNodesChange([{ id: 'moving', type: 'position', position: { x: 1200, y: 20 }, dragging: false }])

    const byId = new Map(useRFStore.getState().nodes.map(node => [node.id, node]))
    expect(byId.get('moving')).toMatchObject({ parentId: undefined, position: { x: 1300, y: 120 } })
    expect(byId.get('group')?.style).toMatchObject({ width: 806, height: 640 })
    expect(getNodeAbsPosition(byId.get('portrait')!, byId)).toEqual({ x: 120, y: 120 })
    expect(byId.get('portrait')?.data.persistedSize).toEqual({ width: 320, height: 208 })
    const saved = fromReactFlowGraph({ nodes: useRFStore.getState().nodes, edges: [], graphId: 'graph', name: '画布',
      viewport: { x: 0, y: 0, zoom: 1 } })
    expect(saved.nodes.find(node => node.id === group.id)?.size).toEqual({ width: 806, height: 640 })
    expect(saved.nodes.find(node => node.id === portrait.id)?.size).toEqual({ width: 320, height: 208 })
  })

  it('组内移动 Entity 后按两个卡片的可见高度重算并保存组框', () => {
    const connections = { incoming: [], outgoing: [] }
    const group: GraphNode = { id: 'group', version: 0, node_type: 'group', kind: 'group', source: '', name: '组',
      position: { x: 100, y: 100 }, size: { width: 1200, height: 650 }, status: {}, connections,
      inputs: {}, content: { selected_result_id: null, results: [] } }
    const entity: GraphNode = { id: 'entity-a', version: 0, node_type: 'task', kind: 'entity', source: 'entity', name: '主体', group_id: group.id,
      position: { x: 20, y: 20 }, size: { width: 420, height: 240 }, status: { state: 'idle', job_id: null, error: null }, connections,
      inputs: {}, content: { selected_result_id: null, results: [{ id: 'main-result', media_type: 'image' as const, type: 'main' as const, function_type: 'character' as const }] } }
    const nodes = toReactFlowNodes({ nodes: [group, entity,
      { ...entity, id: 'entity-b', position: { x: 500, y: 20 } },
    ] }).map(node => node.type === 'taskNode' ? { ...node, measured: { width: 420, height: 520 } } : node)
    useRFStore.setState({ nodes, edges: [], historyPast: [], historyFuture: [] })

    useRFStore.getState().onNodesChange([{ id: 'entity-b', type: 'position', position: { x: 550, y: 60 }, dragging: true }])
    useRFStore.getState().onNodesChange([{ id: 'entity-b', type: 'position', position: { x: 550, y: 60 }, dragging: false }])

    const state = useRFStore.getState()
    expect(state.nodes.find(node => node.id === 'entity-b')?.parentId).toBe(group.id)
    expect(state.nodes.find(node => node.id === group.id)?.style).toMatchObject({ width: 1056, height: 600 })
    const saved = fromReactFlowGraph({ nodes: state.nodes, edges: [], graphId: 'graph', name: '画布', viewport: { x: 0, y: 0, zoom: 1 } })
    expect(saved.nodes.find(node => node.id === group.id)?.size).toEqual({ width: 1056, height: 600 })
    expect(saved.nodes.find(node => node.id === entity.id)?.size).toEqual({ width: 420, height: 240 })
  })

  it('React Flow 直接移除子节点时也解散单节点组', () => {
    const nodes: Node[] = [
      { id: 'group', type: 'groupNode', position: { x: 100, y: 100 }, data: { connections: { incoming: [], outgoing: [] } } },
      { id: 'a', type: 'taskNode', parentId: 'group', position: { x: 20, y: 30 }, data: { connections: { incoming: [], outgoing: [] } } },
      { id: 'b', type: 'taskNode', parentId: 'group', position: { x: 200, y: 30 }, data: { connections: { incoming: [], outgoing: [] } } },
    ]
    useRFStore.setState({ nodes, edges: [], historyPast: [], historyFuture: [] })

    useRFStore.getState().onNodesChange([{ id: 'b', type: 'remove' }])

    expect(useRFStore.getState().nodes).toMatchObject([
      { id: 'a', parentId: undefined, position: { x: 120, y: 130 } },
    ])
    expect(useRFStore.getState().historyPast).toHaveLength(1)
  })

  it('程序化建组仅收到一个有效节点时不创建组', () => {
    const nodes: Node[] = [{ id: 'a', type: 'taskNode', position: { x: 20, y: 30 }, data: { connections: { incoming: [], outgoing: [] } } }]
    useRFStore.setState({ nodes, edges: [], historyPast: [], historyFuture: [] })

    expect(useRFStore.getState().createGroupForNodeIds(['a', 'a'])).toBeNull()
    expect(useRFStore.getState().nodes).toEqual(nodes)
    expect(useRFStore.getState().historyPast).toHaveLength(0)
  })
})


describe('按选区断开上下游连线', () => {
  // 组内 a → b，两端都有跨组连线，两个下游节点还各有一条来自组外的入线。
  function prepareSelection(selected: string[]) {
    const group = groupDataToGraphNode({ id: 'g', version: 0, node_type: 'group', kind: 'group', source: '', name: '组',
      position: { x: 0, y: 0 }, size: { width: 520, height: 400 } })
    const tasks = ['up', 'a', 'b', 'down', 'other'].map(id => ({
      ...regenerationFixture('image'), id, group_id: id === 'a' || id === 'b' ? 'g' : null,
    }))
    tasks[2].inputs = { prompt: '@外 @内', media_inputs: [
      { id: 'up', type: 'image', name: '外', range: [[0, 2]] },
      { id: 'a', type: 'image', name: '内', range: [[3, 5]] },
    ] }
    const nodes = toReactFlowNodes({ nodes: [group, ...tasks] }).map(node => ({ ...node, selected: selected.includes(node.id) }))
    const links: [string, string, number][] = [
      ['up', 'a', 0], ['up', 'b', 0], ['a', 'b', 1], ['b', 'down', 0], ['other', 'down', 1], ['a', 'other', 0], ['up', 'other', 1],
    ]
    const edges = links.map(([source, target, order]) => ({ id: source + '-' + target, source, target, data: { role: 'image', order } }))
    useRFStore.setState({ nodes: syncCanvasNodeConnections(nodes, edges), edges, historyPast: [], historyFuture: [] })
    return useRFStore.getState()
  }

  it('同批删除多个目标的入线并选中其他边，分别重排且可整体撤销重做', () => {
    const before = prepareSelection(['a'])
    before.onEdgesChange([
      { type: 'remove', id: 'up-b' },
      { type: 'remove', id: 'b-down' },
      { type: 'select', id: 'up-other', selected: true },
      { type: 'remove', id: 'up-a' },
    ])
    const after = useRFStore.getState()
    expect(after.edges.map(edge => [edge.id, edge.data?.order])).toEqual([
      ['a-b', 0], ['other-down', 0], ['a-other', 0], ['up-other', 1],
    ])
    expect(after.edges.at(-1)?.selected).toBe(true)
    expect(after.nodes.find(node => node.id === 'b')!.data).toMatchObject({
      connections: { incoming: [{ id: 'a', order: 0 }] },
      inputs: { prompt: '外 @内', media_inputs: [{ id: 'a', range: [[2, 4]] }] },
    })
    expect(after.historyPast).toHaveLength(1)
    after.undo()
    expect(useRFStore.getState().edges).toEqual(before.edges)
    useRFStore.getState().redo()
    expect(useRFStore.getState().edges).toEqual(after.edges)
    expect(useRFStore.getState().nodes).toEqual(after.nodes)
  })

  it.each([{ selected: ['a', 'b'] }, { selected: ['g'] }])('选中 $selected 仅断开跨选区入线，保存保留内部引用和节点', ({ selected }) => {
    const before = prepareSelection(selected)
    expect(before.disconnectSelection('incoming')).toBe(true)
    const { nodes, edges, historyPast } = useRFStore.getState()
    expect(nodes.filter(node => node.selected).map(node => node.id)).toEqual(selected)
    expect(edges.map(edge => edge.id)).toEqual(['a-b', 'b-down', 'other-down', 'a-other', 'up-other'])
    expect(historyPast).toHaveLength(0)
    const saved = fromReactFlowGraph({ nodes, edges, graphId: 'f', name: '', viewport: { x: 0, y: 0, zoom: 1 } })
    expect(saved.nodes).toHaveLength(nodes.length)
    expect(saved.nodes.find(node => node.id === 'up')!.connections.outgoing).toEqual([{ id: 'other', role: 'image', order: 1 }])
    expect(saved.nodes.find(node => node.id === 'a')!.connections.outgoing[0]).toMatchObject({ id: 'b', order: 0 })
    expect(saved.nodes.find(node => node.id === 'b')).toMatchObject({
      connections: { incoming: [{ id: 'a', role: 'image', order: 0 }] },
      inputs: { prompt: '外 @内', media_inputs: [{ id: 'a', range: [[2, 4]] }] },
    })
    expect(toReactFlowEdges(saved)).toHaveLength(5)
  })

  it('批量断出线仅重排受影响目标，撤销和重做其他编辑不会恢复断线', () => {
    const store = prepareSelection(['a', 'b'])
    store.updateNodeLabel('other', '第一次')
    store.updateNodeLabel('other', '第二次')
    store.undo()
    expect(store.disconnectSelection('outgoing')).toBe(true)
    expect(useRFStore.getState().edges.map(edge => edge.data?.order)).toEqual([0, 0, 1, 0, 0])
    expect(useRFStore.getState().historyPast).toHaveLength(1)
    expect(useRFStore.getState().historyFuture).toHaveLength(1)
    store.redo()
    expect(useRFStore.getState().nodes.find(node => node.id === 'other')!.data.label).toBe('第二次')
    store.undo()
    store.undo()
    const { nodes, edges } = useRFStore.getState()
    expect(edges.map(edge => edge.id)).toEqual(['up-a', 'up-b', 'a-b', 'other-down', 'up-other'])
    expect(nodes.find(node => node.id === 'down')!.data.connections).toMatchObject({ incoming: [{ id: 'other', order: 0 }] })
    expect(nodes.find(node => node.id === 'other')!.data.connections).toMatchObject({
      incoming: [{ id: 'up', order: 0 }], outgoing: [{ id: 'down', order: 0 }],
    })
  })

  it('无选区、只读或无匹配边时不写图，单选组员只断开该节点的直接出线', () => {
    const empty = prepareSelection([])
    expect(empty.disconnectSelection('incoming')).toBe(false)
    expect(useRFStore.getState()).toBe(empty)
    const store = prepareSelection(['a'])
    const viewOnly = useUIStore.getState().viewOnly
    try {
      useUIStore.setState({ viewOnly: true })
      expect(store.disconnectSelection('outgoing')).toBe(false)
      expect(useRFStore.getState()).toBe(store)
    } finally { useUIStore.setState({ viewOnly }) }
    expect(store.disconnectSelection('outgoing')).toBe(true)
    const after = useRFStore.getState()
    expect(after.edges.map(edge => edge.id)).toEqual(['up-a', 'up-b', 'b-down', 'other-down', 'up-other'])
    expect(after.disconnectSelection('outgoing')).toBe(false)
    expect(useRFStore.getState()).toBe(after)
  })
})

describe('组与跨组成员复制', () => {
  // 使用真实组协议投影，确认复制的成员坐标和未选中的内部连线。
  const fixture = () => {
    const group = (id: string, x: number): GraphNode => groupDataToGraphNode({ id, version: 0, node_type: 'group', kind: 'group', source: 'generate', name: id, position: { x, y: 100 }, size: { width: 500, height: 400 } })
    const a = { ...regenerationFixture('text'), id: 'a', group_id: 'g1', position: { x: 60, y: 30 }, connections: { incoming: [], outgoing: [{ id: 'b', role: 'text', order: 0 }] } }
    const b = { ...regenerationFixture('text'), id: 'b', group_id: 'g2', position: { x: 70, y: 40 }, connections: { incoming: [{ id: 'a', role: 'text', order: 0 }], outgoing: [] } }
    return [group('g1', 100), group('g2', 1100), a, b]
  }
  it.each([true, false])('工作流导入保留组内坐标和内部连线，交互已经变化时不抢选区，交互变化 %s', changed => {
    const raw = fixture()
    const nodes = toReactFlowNodes({ nodes: raw })
    const edges = toReactFlowEdges({ nodes: raw })
    const graph = fromReactFlowGraph({ nodes, edges, graphId: 'f', name: '导入', viewport: { x: 0, y: 0, zoom: 1 } })
    const [original] = toReactFlowNodes({ nodes: [{ ...regenerationFixture('image'), id: 'original' }] })
    useRFStore.setState({ nodes: [{ ...original, selected: true }], edges: [], historyPast: [], historyFuture: [] })
    useRFStore.getState().importWorkflow(graph, { x: 3000, y: 500 }, changed ? { interactionVersion: -1 } : {})
    const state = useRFStore.getState()
    const added = state.nodes.filter(node => node.id !== original.id)
    expect(added).toHaveLength(4)
    expect(state.nodes.find(node => node.id === original.id)?.selected).toBe(changed)
    expect(added.every(node => node.selected === !changed && node.dragging === false)).toBe(true)
    expect(added.filter(node => node.parentId).map(node => node.position)).toEqual([raw[2].position, raw[3].position])
    expect(state.edges).toHaveLength(1)
    const [edge] = state.edges
    expect(edge.animated).toBe(false)
    expect(added.find(node => node.id === edge.source)?.parentId).toBeTruthy()
    expect(added.find(node => node.id === edge.target)?.parentId).toBeTruthy()
    expect(state.historyPast).toHaveLength(1)
    state.undo()
    expect(useRFStore.getState().nodes.map(node => node.id)).toEqual(['original'])
  })

  it('不同组成员单独复制后保持世界坐标间距并保留内部边', () => {
    const raw = fixture()
    useRFStore.setState({ nodes: toReactFlowNodes({ nodes: raw }).map(node => ({ ...node, selected: node.id === 'a' || node.id === 'b' })), edges: toReactFlowEdges({ nodes: raw }) })
    useRFStore.getState().copySelected()
    useRFStore.getState().pasteFromClipboardAt({ x: 2000, y: 500 })
    const copies = useRFStore.getState().nodes.filter(node => node.selected)
    expect(copies).toHaveLength(2)
    expect(copies.every(node => !node.parentId)).toBe(true)
    expect(copies[1].position.x - copies[0].position.x).toBe(1010)
    expect(copies[1].position.y - copies[0].position.y).toBe(10)
    expect(useRFStore.getState().edges).toHaveLength(2)
  })
  it('只选组壳也复制完整成员，粘贴后一次撤销移除整组', () => {
    const raw = fixture()
    raw[3].group_id = 'g1'
    useRFStore.setState({ nodes: toReactFlowNodes({ nodes: raw }).map(node => ({ ...node, selected: node.id === 'g1' })), edges: toReactFlowEdges({ nodes: raw }), historyPast: [], historyFuture: [] })
    useRFStore.getState().copySelected()
    useRFStore.getState().pasteFromClipboardAt({ x: 2000, y: 500 })
    expect(useRFStore.getState().nodes).toHaveLength(7)
    const newGroup = useRFStore.getState().nodes.find(node => node.selected && node.type === 'groupNode')!
    expect(useRFStore.getState().nodes.filter(node => node.parentId === newGroup.id)).toHaveLength(2)
    useRFStore.getState().undo()
    expect(useRFStore.getState().nodes).toHaveLength(4)
    useRFStore.getState().redo()
    expect(useRFStore.getState().nodes.filter(node => node.parentId === newGroup.id)).toHaveLength(2)
  })
})


it('组内派生节点与连线只占一次撤销，组框扩展不移动原成员', () => {
  const source = { ...regenerationFixture('image'), id: 'source', group_id: 'group' }
  const group = groupDataToGraphNode({ id: 'group', version: 0, node_type: 'group', kind: 'group', source: 'generate', name: '组', position: { x: 900, y: 500 }, size: { width: 500, height: 400 } })
  useCanvasModelCatalogStore.setState({ config: { node_types: [], connection_rules: [{ source: 'image', target: 'image', allowed: true }] } as unknown as CanvasConfigData,
    templates: { templates: { image: { nodes: [regenerationFixture('image')] } } } as unknown as CanvasNodeTemplatesData,
    response: { data: { models: [] } } as unknown as NonNullable<typeof originalCatalog.response> })
  const initial = toReactFlowNodes({ nodes: [group, source] })
  useRFStore.setState({ nodes: initial, edges: [], historyPast: [], historyFuture: [] })
  const before = getNodeAbsPosition(initial[1], new Map(initial.map(node => [node.id, node])))
  useRFStore.getState().addNode('taskNode', undefined, { kind: 'image', parentId: 'group', position: { x: 600, y: 40 },
    connectFrom: { source: 'source', sourceHandle: 'out-image', targetHandle: 'in-image' } })
  const state = useRFStore.getState()
  expect(state.historyPast).toHaveLength(1)
  expect(state.edges).toHaveLength(1)
  expect(getNodeAbsPosition(state.nodes.find(node => node.id === 'source')!, new Map(state.nodes.map(node => [node.id, node])))).toEqual(before)
  state.undo()
  expect(useRFStore.getState().nodes).toEqual(initial)
  expect(useRFStore.getState().edges).toEqual([])
  useRFStore.getState().redo()
  expect(useRFStore.getState().nodes).toHaveLength(3)
  expect(useRFStore.getState().edges).toHaveLength(1)
})

it('组内上传替换为大图后扩张组框，历史快照保持各自坐标', () => {
  const group = groupDataToGraphNode({ id: 'group', version: 0, node_type: 'group', kind: 'group', source: 'generate', name: '组', position: { x: 900, y: 500 }, size: { width: 450, height: 300 } })
  const placeholder: Node = { id: 'upload', type: 'taskNode', parentId: 'group', position: { x: 64, y: 32 }, style: { width: 320, height: 208 }, data: { kind: 'image', __canvasUploadPlaceholder: true, status: 'queued' } }
  const initial = [...toReactFlowNodes({ nodes: [group] }), placeholder]
  const result = { ...regenerationFixture('image'), id: 'server', group_id: null, content: { selected_result_id: 'image', results: [{ id: 'image', media_type: 'image' as const, http_url: '/image', width: 400, height: 1200 }] } }
  useRFStore.setState({ nodes: initial, edges: [], historyPast: [{ nodes: initial, edges: [] }], historyFuture: [] })
  useRFStore.getState().replaceUploadPlaceholderWithServerNode('upload', toReactFlowNodes({ nodes: [result] })[0])
  expect(Number(useRFStore.getState().nodes[0].style?.height)).toBe(32 + 720 + 30 + 20)
  useRFStore.getState().undo()
  const state = useRFStore.getState()
  expect(state.nodes[1]).toMatchObject({ id: 'server', position: { x: 64, y: 32 }, parentId: 'group' })
  expect(Number(state.nodes[0].style?.height)).toBe(32 + 720 + 30 + 20)
})
