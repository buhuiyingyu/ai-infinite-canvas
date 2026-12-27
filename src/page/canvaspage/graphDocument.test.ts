// 验证当前画布图协议、节点投影、编辑保存与结果尺寸的往返行为。
import { describe, expect, it, vi } from 'vitest'
import {
  fromReactFlowGraph,
  removeGraphNode,
  toReactFlowEdges,
  toReactFlowNodes,
  validateCanvasGraph,
  type CanvasGraph,
  type GraphNode,
} from './graphDocument'
import { getNodeSize } from './utils/nodeBounds'
import { extractCanvasGraph, readCanvasGraph } from './utils/serialization'
import { getCachedCanvasGraph, normalizeGraphFlowDto, projectCanvasGraph } from '@/lib/flows/flowGraphAdapter'
import { useRFStore } from '@/stores/canvasStore'
import { useCanvasModelCatalogStore } from '@/stores/canvasModelCatalogStore'
import { useUIStore } from '@/stores/uiStore'
import { convertCanvasResources } from '@/api/canvasResources'
import { convertAndAddCanvasResources, projectCanvasResourceNodes } from './import/canvasResourceNodes'
import { convertChatResources, planChatReferenceNodes, prepareChatResources } from './chat/chatReferencePreparation'
import { CANVAS_UPLOAD_PLACEHOLDER, withoutCanvasUploadPlaceholders } from './import/canvasUploadPlaceholder'
import { buildCanvasModelSelectionPatch, type CanvasConfigBundle } from './canvasConfigRuntime'

vi.mock('@/api/canvasResources', () => ({ convertCanvasResources: vi.fn() }))

const makeNode = (id: string, x: number): GraphNode => ({
  id,
  node_type: 'task',
  kind: 'text',
  name: id,
  group_id: null,
  position: { x, y: 40 },
  size: { width: 200, height: 160 },
  status: { state: 'idle', job_id: null, error: null },
  connections: { incoming: [], outgoing: [] },
  inputs: {},
  content: { selected_result_id: null, results: [] },
})

/** 从普通测试节点建立无成员归属字段的组根，保持其余图字段一致。 */
function makeGroupNode(id: string, x: number): GraphNode {
  const { group_id: _groupId, ...fields } = makeNode(id, x)
  return { ...fields, node_type: 'group', kind: 'group' }
}

const makeGraph = (): CanvasGraph => ({
  format: 'canvas-graph',
  version: 1,
  graphId: 'graph-1',
  revision: 0,
  name: 'test',
  maxGroupDepth: 1,
  viewport: { x: 0, y: 0, zoom: 1 },
  creationOptions: [],
  canvasActions: [],
  nodes: [makeNode('a', 100), makeNode('b', 400)],
})

// 构造已连接的文档样例，两端 ID 分别是对方的画布节点 ID。
function connectedGraph(): CanvasGraph {
  const graph = makeGraph()
  graph.nodes[0].connections.outgoing = [{ id: 'b', role: 'prompt', order: 0 }]
  graph.nodes[1].connections.incoming = [{ id: 'a', role: 'prompt', order: 0 }]
  return graph
}

describe('canvas graph ownership', () => {
  it.each(['text', 'image', 'video', 'audio'] as const)('%s 切到无模式无参数模型后，保存回读不复活旧模式和参数', kind => {
    const graph = makeGraph()
    graph.nodes = [{ ...makeNode('switch', 100), kind, source: 'generate', inputs: {
      model: { id: 'old', version: 'v1' }, capability: 'old-mode', parameters: { old_only: true },
      prompt: '保留提示词', skills: [], backendInput: { enabled: false },
    } }]
    const nodes = toReactFlowNodes(graph)
    const models = [{ id: 'new', name: '无参数模型', node_type: kind, description: '', require_face_audit: false, materials: {} }]
    nodes[0].data = { ...nodes[0].data, ...buildCanvasModelSelectionPatch(kind,
      { modelId: 'new', capabilityKey: '', parameterValues: {} }, { models } as CanvasConfigBundle, nodes[0].data.inputs) }
    const saved = fromReactFlowGraph({ nodes, edges: [], graphId: graph.graphId, name: graph.name, viewport: graph.viewport })
    expect(saved.nodes[0].inputs).toEqual({ model: { id: 'new', version: 'v1' }, prompt: '保留提示词', skill_refs: [], backendInput: { enabled: false } })
    expect(toReactFlowNodes(JSON.parse(JSON.stringify(saved)))[0].data.inputs).toEqual(saved.nodes[0].inputs)
    expect(graph.nodes[0].inputs).toHaveProperty('capability', 'old-mode')
    expect(saved.nodes[0].content).toEqual(graph.nodes[0].content)
  })

  it('旧 textDocument 不进入运行态、原图缓存或保存图，也不回填 prompt', () => {
    const graph = makeGraph()
    const legacyDocument = { type: 'doc', content: [{ type: 'unknownBlock' }] }
    graph.nodes[0] = { ...graph.nodes[0], textDocument: legacyDocument,
      inputs: { prompt: '', textDocument: legacyDocument, model: { id: 'model' }, parameters: { custom: true } } }
    const { nodes, edges } = projectCanvasGraph('legacy-text-document', graph)
    const data = nodes[0].data
    expect(data.prompt).toBe('')
    expect(data).not.toHaveProperty('textDocument')
    expect(data.inputs).not.toHaveProperty('textDocument')
    expect(data.graphNode).not.toHaveProperty('textDocument')
    expect(getCachedCanvasGraph('legacy-text-document')?.nodes[0].inputs).not.toHaveProperty('textDocument')
    // 模拟撤销或旧快照绕过加载清理；保存出口仍须阻止原图合并复活旧字段。
    data.graphNode = graph.nodes[0]
    data.inputs = { ...graph.nodes[0].inputs, prompt: '新正文' }
    data.textDocument = legacyDocument
    const saved = fromReactFlowGraph({ nodes, edges, graphId: graph.graphId, name: graph.name, viewport: graph.viewport })
    expect(saved.nodes[0]).not.toHaveProperty('textDocument')
    expect(saved.nodes[0].inputs).toEqual({ prompt: '新正文', model: { id: 'model' }, parameters: { custom: true } })
    expect(graph.nodes[0].inputs).toHaveProperty('textDocument')
    expect(toReactFlowNodes(JSON.parse(JSON.stringify(saved)))[0].data.prompt).toBe('新正文')
  })

  it('上传展示占位及其临时连线不进入可保存图，其他节点仍可保存', () => {
    const baseline = makeGraph()
    baseline.nodes.forEach(node => { node.version = 0 })
    const nodes = toReactFlowNodes(baseline)
    const placeholder = { id: 'upload-progress', type: 'taskNode', position: { x: 8, y: 16 },
      data: { kind: 'image', status: 'queued', [CANVAS_UPLOAD_PLACEHOLDER]: true } }
    const filtered = withoutCanvasUploadPlaceholders({ nodes: [...nodes, placeholder], edges: [
      { id: 'temporary', source: 'a', target: placeholder.id },
    ] })
    const saved = fromReactFlowGraph({ graphId: 'graph-1', name: 'test', nodes: filtered.nodes,
      edges: filtered.edges, viewport: { x: 0, y: 0, zoom: 1 }, previous: baseline })
    expect(saved.nodes.map(node => node.id)).toEqual(['a', 'b'])
    expect(saved.nodes.every(node => node.version !== undefined)).toBe(true)
    expect(saved.nodes[0].connections.outgoing).toEqual([])
  })

  it('会话和直接入图都批量转换 Entity，直接消费返回节点且不匹配主体 ID', async () => {
    // 主体的真实业务身份与画布节点 ID 不同，名称也可能重复。
    const entity = (id: string) => ({ ...makeNode('node-' + id, 0), kind: 'entity', source: 'entity', name: '同名',
      content: { selected_result_id: '', results: [{ id: 'main-result', media_type: 'image' as const, type: 'main' as const, function_type: 'character' as const, http_url: 'https://example.test/main', thumbnail_url: 'https://example.test/thumb', isAssetRegistered: false }, { id: 'triple-result', media_type: 'image' as const, type: 'triple' as const, function_type: 'character' as const, width: null, height: null, isAssetRegistered: true }] } })
    const raw = [entity('乙'), entity('甲')]
    const previousUi = useUIStore.getState()
    const previous = useRFStore.getState()
    useUIStore.setState({ currentFlow: { ...previousUi.currentFlow, id: 'flow' }, viewOnly: false })
    useRFStore.setState({ nodes: [], edges: [] })
    try {
      vi.mocked(convertCanvasResources).mockResolvedValue(raw)
      const references = await convertChatResources([], ['甲', '乙'])
      const plan = planChatReferenceNodes(references, [])
      // 返回顺序就是展示顺序，不映射或补写主体业务身份。
      expect(plan.refs.map(ref => ref.id)).toEqual(['node-乙', 'node-甲'])
      expect(useRFStore.getState().nodes).toHaveLength(0)
      const nodes = await convertAndAddCanvasResources({ entityIds: ['甲', '乙'] })
      expect(convertCanvasResources).toHaveBeenCalledTimes(2)
      expect(convertCanvasResources).toHaveBeenNthCalledWith(2, { assetIds: [], entityIds: ['甲', '乙'] })
      const saved = fromReactFlowGraph({ nodes, edges: [], graphId: 'graph', name: '', viewport: makeGraph().viewport })
      expect(saved.nodes.map(node => node.content)).toEqual([raw[0].content, raw[1].content])
      const reuse = await prepareChatResources([], [{ reference: references[0] }])
      expect(reuse.media[0]).toBe(references[0])
      expect(convertCanvasResources).toHaveBeenCalledTimes(2)
      useRFStore.setState({ nodes: [] })
      vi.mocked(convertCanvasResources).mockResolvedValue([raw[0]])
      await convertAndAddCanvasResources({ entityIds: ['甲', '乙'] })
      expect(useRFStore.getState().nodes).toHaveLength(1)
      expect(() => projectCanvasResourceNodes([{ ...raw[0], content: { selected_result_id: '', results: [] } }], [])).not.toThrow()
    } finally {
      vi.mocked(convertCanvasResources).mockReset()
      useRFStore.setState(previous)
      useUIStore.setState(previousUi)
    }
  })

  it('加入会话时批量转换素材与主体，发送不再转换并复用已有画布引用', async () => {
    const image = { ...makeNode('archive', 0), kind: 'image', source: 'archives',
      content: { selected_result_id: 'result', results: [{ id: 'result', media_type: 'image', asset_id: 'asset', http_url: 'https://example.test/img' }] } }
    const entity = { ...makeNode('entity-node', 0), kind: 'entity', source: 'entity', content: { selected_result_id: '', results: [{ id: 'main-result', media_type: 'image' as const, type: 'main' as const, function_type: 'character' as const }] } }
    vi.mocked(convertCanvasResources).mockResolvedValueOnce([entity, image])
    try {
      const converted = await convertChatResources(['asset'], ['subject'])
      const { media } = await prepareChatResources([
        converted.find(item => item.kind === 'image')!,
        { key: 'canvas:1', nodeId: 'existing', kind: 'image', label: '画布图', url: 'https://example.test/current' },
      ], [{ reference: converted.find(item => item.kind === 'entity')! }])
      expect(convertCanvasResources).toHaveBeenCalledTimes(1)
      expect(convertCanvasResources).toHaveBeenCalledWith({ assetIds: ['asset'], entityIds: ['subject'] })
      // 未带排序序号的已有引用可能在前，按身份检查完整节点而非固定下标。
      expect(media.find(item => item.key === converted.find(ref => ref.kind === 'image')!.key)?.canvasGraph).toEqual({ nodes: [image] })
      expect(media.some(item => item.nodeId === 'existing')).toBe(true)
      expect(planChatReferenceNodes(media, []).refs.map(ref => ref.id)).toContain('entity-node')
    } finally { vi.mocked(convertCanvasResources).mockReset() }
  })

  it('上传及档案导入保留实际字段、类型和空状态，保存不会恢复旧键', () => {
    const result = { id: 'result-1', media_type: 'image', asset_id: 'asset-1', name: 'test.png',
      thumbnail_url: 'https://example.test/thumb', http_url: 'https://example.test/full', url: 'gs://bucket/image', width: 2048,
      height: 2048, file_format: 'png', isAssetRegistered: false }
    const base = { ...makeNode('image', 0), version: 0, kind: 'image', content: { selected_result_id: result.id, results: [result] } }
    for (const raw of [
      { ...base, source: 'upload', isAssetRegistered: false, status: {} },
      { ...base, source: 'archives', position: {}, size: { width: null, height: null }, status: { state: 'success', job_id: null, error: null } },
    ]) {
      const [node] = projectCanvasResourceNodes([raw], [])
      expect(node.data).not.toHaveProperty('imageUrl')
      const saved = fromReactFlowGraph({ nodes: [node], edges: [], graphId: 'graph', name: '', viewport: makeGraph().viewport })
      expect(saved.nodes[0].status).toEqual(raw.status)
      expect(saved.nodes[0].content).toEqual(base.content)
      expect(saved.nodes[0].isAssetRegistered).toBe('isAssetRegistered' in raw ? false : undefined)
      expect(saved.nodes[0].inputs).toEqual({})
      expect(toReactFlowNodes(saved)[0].data.content).toEqual(base.content)
      expect(projectCanvasResourceNodes([{ ...raw, size: { width: '100' } }], [])[0].data.graphNode).toMatchObject({ size: { width: '100' } })
      expect(() => projectCanvasResourceNodes([{ ...raw, content: { ...base.content, selected_result_id: '缺失' } }], [])).toThrow('主结果')
    }
  })

  it('入图读取模板对端引用，新增边与节点进入同一份撤销记录', () => {
    const source = { ...makeNode('one', 0), kind: 'image',
      connections: { incoming: [], outgoing: [{ id: 'two', role: 'reference', order: 0 }] } }
    const target = { ...makeNode('two', 20), kind: 'video',
      connections: { incoming: [{ id: 'one', role: 'reference', order: 0 }], outgoing: [] } }
    const previous = useRFStore.getState()
    try {
      useRFStore.setState({ nodes: [], edges: [], historyPast: [], historyFuture: [] })
      const nodes = projectCanvasResourceNodes([source, target], [])
      useRFStore.getState().appendImportedNodes([nodes[0]])
      expect(useRFStore.getState().nodes).toHaveLength(1)
      expect(useRFStore.getState().edges).toEqual([])
      useRFStore.getState().undo()
      useRFStore.getState().appendImportedNodes(nodes)
      expect(nodes[1].data.graphNode).toEqual(target)
      expect(useRFStore.getState().edges).toMatchObject([{ source: 'one', target: 'two', sourceHandle: 'out-image', targetHandle: 'in-any' }])
      useRFStore.getState().undo()
      expect(useRFStore.getState().edges).toEqual([])
      expect(useRFStore.getState().nodes).toEqual([])
    } finally { useRFStore.setState(previous) }
  })

  it('保存和回读保留相同的三字段引用，包括空角色、空顺序和序号零', () => {
    const graph = makeGraph()
    const nodes = toReactFlowNodes(graph)
    const edge = { id: 'edge-a-b', source: 'a', target: 'b', sourceHandle: 'out', targetHandle: 'in' }
    for (const data of [{ role: '', order: null }, { role: 'reference_image', order: 0 }, { role: 'reference_image', order: 7 }]) {
      const saved = fromReactFlowGraph({ graphId: graph.graphId, name: graph.name, nodes, edges: [{ ...edge, data }], viewport: graph.viewport, previous: graph })
      expect(saved.nodes[0].connections.outgoing).toEqual([{ id: 'b', ...data }])
      expect(saved.nodes[1].connections.incoming).toEqual([{ id: 'a', ...data }])
      const restored = toReactFlowNodes(saved)
      expect(restored[0].data.connections).toEqual({ incoming: [], outgoing: [{ id: 'b', ...data }] })
      expect(restored[1].data.connections).toEqual({ incoming: [{ id: 'a', ...data }], outgoing: [] })
      expect(saved.nodes[0].inputs).not.toHaveProperty('connections')
    }
  })

  it('保存当前 inputs，不恢复旧快照选择或把运行态别名写回输入', () => {
    const graph = makeGraph()
    graph.version = 'opaque-server-version'
    graph.nodes[0].version = 38
    graph.nodes[0].inputs = { model: { id: 'old', version: 'server' }, parameters: {} }
    const nodes = toReactFlowNodes(graph)
    nodes[0].data.inputs = { model: { id: 'selected', version: 'server' }, parameters: { aspect_ratio: 'adaptive', duration_seconds: -1 } }
    nodes[0].data.imageModel = 'stale'
    nodes[0].data.canvasModelSelection = { modelId: 'stale' }
    const saved = fromReactFlowGraph({ graphId: graph.graphId, name: graph.name, nodes, edges: [], viewport: graph.viewport, previous: graph })
    expect(saved.nodes[0].inputs).toEqual(nodes[0].data.inputs)
    expect(saved.nodes[0].version).toBe(38)
    expect(saved.version).toBe('opaque-server-version')
    expect(validateCanvasGraph(saved)).toEqual([])
    expect(fromReactFlowGraph({ graphId: 'new', name: 'new', nodes: [], edges: [], viewport: graph.viewport })).not.toHaveProperty('version')
  })

  it('拒绝已删除的图片编辑和角色节点类型', () => {
    for (const removedKind of ['imageEdit', 'character']) {
      const graph = makeGraph()
      graph.nodes[0].kind = removedKind
      expect(validateCanvasGraph(graph)).toContain(`未注册的任务节点类型：${removedKind}`)
      expect(() => normalizeGraphFlowDto({ id: `removed-${removedKind}`, data: graph } as unknown as Parameters<typeof normalizeGraphFlowDto>[0])).toThrow(`未注册的任务节点类型：${removedKind}`)
    }
  })

  it('服务端节点不带 ports/ui 时可以读取并保存，且不补字段', () => {
    const graph = makeGraph()
    const flow = normalizeGraphFlowDto({ id: 'flow-no-ui', data: graph } as unknown as Parameters<typeof normalizeGraphFlowDto>[0])
    const saved = fromReactFlowGraph({ graphId: graph.graphId, name: graph.name,
      nodes: flow.data.nodes, edges: flow.data.edges, viewport: graph.viewport, previous: flow.data.graph })
    expect(saved.nodes[0]).not.toHaveProperty('ports')
    expect(saved.nodes[0]).not.toHaveProperty('ui')
    expect(validateCanvasGraph(saved)).toEqual([])
  })

  it('后端节点若仍带旧 ports/ui 字段则明确拒绝', () => {
    const graph = makeGraph()
    const old = graph.nodes[0] as GraphNode & Record<string, unknown>
    old.ports = []
    expect(validateCanvasGraph(graph)).toContain('节点字段无效：a/ports')
    delete old.ports
    old.ui = { editor: [], action: [] }
    expect(validateCanvasGraph(graph)).toContain('节点字段无效：a/ui')
  })

  it('缺少当前完整原节点时拒绝保存，不借上一份图重建', () => {
    const previous = makeGraph()
    const nodes = toReactFlowNodes(previous)
    delete nodes[0].data.graphNode
    expect(() => fromReactFlowGraph({ graphId: previous.graphId, name: previous.name, nodes, edges: [],
      viewport: previous.viewport, previous })).toThrow('节点缺少完整原始数据')
  })
  it('当前图片提示词加载、编辑和清空后按原值保存', () => {
    const graph = makeGraph()
    graph.nodes[0].kind = 'image'
    graph.nodes[0].inputs = { prompt: '庭院里的花' }
    const original = structuredClone(graph)
    const nodes = toReactFlowNodes(graph)
    for (const prompt of ['新提示词', '@图片.png1 和 @图片2', '@带 空格😀1', '']) {
      nodes[0].data.prompt = prompt
      const saved = fromReactFlowGraph({ graphId: graph.graphId, name: graph.name, nodes, edges: [], viewport: graph.viewport, previous: graph })
      expect(saved.nodes[0].inputs).toEqual({ prompt })
      expect(toReactFlowNodes(saved)[0].data.prompt).toBe(prompt)
    }
    expect(graph).toEqual(original)
  })

  it('图片提示词与引用身份范围一起保存回读，不把显示编号当来源 ID', () => {
    const graph = makeGraph()
    graph.nodes[0].kind = 'image'
    graph.nodes[0].inputs = { prompt: '😀@图片2生成 @图片2abc', media_inputs: [{ id: 'source-B', type: 'image', name: '图片2', range: [[2, 6], [9, 13]] }] }
    const nodes = toReactFlowNodes(graph)
    const saved = fromReactFlowGraph({ graphId: graph.graphId, name: graph.name, nodes, edges: [], viewport: graph.viewport, previous: graph })
    expect(saved.nodes[0].inputs).toEqual(graph.nodes[0].inputs)
    expect(toReactFlowNodes(JSON.parse(JSON.stringify(saved)))[0].data.inputs).toEqual(graph.nodes[0].inputs)
  })

  it('拒绝未注册的任务节点，加载失败而不是转换为文本', () => {
    const graph = makeGraph()
    graph.nodes[0].kind = 'removed-kind'
    expect(validateCanvasGraph(graph)).toContain('未注册的任务节点类型：removed-kind')
    expect(() => projectCanvasGraph('removed-kind-check', graph)).toThrow('未注册的任务节点类型')
  })
  it('拒绝重复的有向节点对', () => {
    const graph = connectedGraph()
    graph.nodes[0].connections.outgoing.push({ id: 'b', role: 'prompt', order: 0 })
    expect(validateCanvasGraph(graph)).toContain('重复连接节点：a → b')
  })

  it('保存时丢弃运行态的边 ID、走线方式及端口', () => {
    const graph = fromReactFlowGraph({
      graphId: 'graph-1', name: 'test', viewport: { x: 0, y: 0, zoom: 1 },
      nodes: toReactFlowNodes({ ...makeGraph(), nodes: [
        { ...makeNode('a', 0), name: 'A', inputs: { prompt: 'hello' } },
        { ...makeNode('b', 200), kind: 'image', name: 'B' },
      ] }),
      edges: [{ id: 'edge-1', source: 'a', sourceHandle: 'out-text', target: 'b', targetHandle: 'in-text', data: { relationshipKind: 'reference', role: 'prompt', order: null } }],
    })
    expect(graph.nodes[0].connections.outgoing).toEqual([{ id: 'b', role: 'prompt', order: null }])
    expect(graph.nodes[1].connections.incoming).toEqual([{ id: 'a', role: 'prompt', order: null }])
    expect(graph.nodes.find(node => node.id === 'a')?.inputs.prompt).toBe('hello')
    expect(validateCanvasGraph(graph)).toEqual([])
  })

  it('允许单边和悬空引用，仍拒绝两端值冲突', () => {
    const graph = connectedGraph()
    const missing = { ...graph, nodes: graph.nodes.map(node => node.id === 'b' ? { ...node, connections: { ...node.connections, incoming: [] } } : node) }
    expect(validateCanvasGraph(missing)).toEqual([])
    const conflicting = { ...graph, nodes: graph.nodes.map(node => node.id === 'b' ? { ...node, connections: { ...node.connections, incoming: [{ ...node.connections.incoming[0], role: 'other' }] } } : node) }
    expect(validateCanvasGraph(conflicting)).toContain('连线两端角色或顺序不一致：a → b')
    graph.nodes[1].connections.incoming[0].order = null
    expect(validateCanvasGraph(graph)).toContain('连线两端角色或顺序不一致：a → b')
    graph.nodes[0].connections.outgoing[0].id = 'asset-id'
    expect(validateCanvasGraph(graph)).toEqual([])
  })

  it.each(['缺失上游', '缺失下游', '只有入线', '只有出线'])('%s 加载、缓存与保存统一清理关系且不改结果', scenario => {
    const graph = connectedGraph()
    graph.nodes.forEach(node => { node.version = 4 })
    graph.nodes[1].connections.incoming[0].server = '保留引用扩展'
    graph.nodes[1].connections.server = '保留容器扩展'
    if (scenario === '缺失上游') graph.nodes = [graph.nodes[1]]
    if (scenario === '缺失下游') graph.nodes = [graph.nodes[0]]
    if (scenario === '只有入线') graph.nodes[0].connections.outgoing = []
    if (scenario === '只有出线') graph.nodes[1].connections.incoming = []
    const original = structuredClone(graph)
    const projected = projectCanvasGraph(scenario, graph)
    expect(projected.edges).toHaveLength(scenario === '只有入线' ? 1 : 0)
    const saved = fromReactFlowGraph({ ...projected, graphId: scenario, name: graph.name, viewport: graph.viewport })
    expect(validateCanvasGraph(saved)).toEqual([])
    expect(getCachedCanvasGraph(scenario)?.nodes.map(node => node.connections)).toEqual(saved.nodes.map(node => node.connections))
    expect(saved.nodes.map(node => [node.content, node.inputs, node.version])).toEqual(graph.nodes.map(node => [node.content, node.inputs, node.version]))
    expect(graph).toEqual(original)
    if (scenario === '只有入线') {
      expect(saved.nodes[0].connections.outgoing).toEqual([{ id: 'b', role: 'prompt', order: 0 }])
      expect(saved.nodes[1].connections.incoming[0].server).toBe('保留引用扩展')
    } else expect(saved.nodes.every(node => !node.connections.incoming.length && !node.connections.outgoing.length)).toBe(true)
    expect(readCanvasGraph(saved).edges).toEqual(projected.edges)
  })

  it('仅有入线记录的环仍被拒绝，过期出线不产生假环', () => {
    const graph = connectedGraph()
    graph.nodes[0].connections.outgoing = []
    graph.nodes[0].connections.incoming = [{ id: 'b', role: 'text', order: null }]
    expect(validateCanvasGraph(graph)).toContain('连线不能形成环')
    graph.nodes[0].connections.incoming = []
    graph.nodes[1].connections.outgoing = [{ id: 'a', role: 'text', order: null }]
    expect(validateCanvasGraph(graph)).toEqual([])
  })

  it('两端引用齐全时仍拒绝自连和有向环', () => {
    const graph = connectedGraph()
    graph.nodes[1].connections.outgoing.push({ id: 'a', role: '', order: null })
    graph.nodes[0].connections.incoming.push({ id: 'b', role: '', order: null })
    expect(() => projectCanvasGraph('cycle', graph)).toThrow('连线不能形成环')
    graph.nodes[0].connections.outgoing.push({ id: 'a', role: '', order: null })
    graph.nodes[0].connections.incoming.push({ id: 'a', role: '', order: null })
    expect(validateCanvasGraph(graph)).toContain('节点不能连接自身：a')
  })

  it('导入 JSON 与整图回读均将双向引用绘制为一条边', () => {
    const graph = connectedGraph()
    const imported = extractCanvasGraph(JSON.parse(JSON.stringify(graph)))
    expect(imported?.nodes).toHaveLength(2)
    expect(imported?.edges).toMatchObject([{ source: 'a', target: 'b', data: { role: 'prompt', order: 0 } }])
    expect(projectCanvasGraph(graph.graphId, graph).edges).toEqual(imported?.edges)
    expect(extractCanvasGraph({ nodes: imported?.nodes, edges: imported?.edges })).toBeNull()
    expect(extractCanvasGraph({ ...graph, edges: imported?.edges })).toBeNull()
  })

  it('上传和转换节点、完整快照和本地回读保留空对端身份保护', () => {
    const graph = connectedGraph()
    graph.nodes[0].connections.outgoing = [{ id: '', role: '', order: null }]
    const json = JSON.stringify(graph)
    expect(() => projectCanvasResourceNodes(graph.nodes, [])).toThrow()
    expect(() => projectCanvasGraph('invalid', graph)).toThrow('a/connections')
    expect(() => readCanvasGraph(JSON.parse(json))).toThrow('a/connections')
    expect(JSON.stringify(graph)).toBe(json)
  })

  it('有多个来源和目标时，各个引用数组能原样往返，界面排序不写回原顺序', () => {
    const graph = makeGraph()
    const [first, second, left, right] = ['first', 'second', 'left', 'right'].map((id, index) => makeNode(id, index * 80))
    graph.nodes = [second, first, left, right]
    left.connections.outgoing = [{ id: first.id, role: '', order: null }, { id: second.id, role: '', order: null }]
    right.connections.outgoing = [{ id: first.id, role: 'prompt', order: 0 }]
    first.connections.incoming = [{ id: left.id, role: '', order: null }, { id: right.id, role: 'prompt', order: 0 }]
    second.connections.incoming = [{ id: left.id, role: '', order: null }]
    const { nodes, edges } = projectCanvasGraph('mixed-order', graph)
    expect(edges.filter(edge => edge.target === first.id).map(edge => edge.data?.order)).toEqual([0, null])
    const original = useRFStore.getState()
    try {
      original.load({ nodes, edges }, { layout: 'preserve' })
      const current = useRFStore.getState()
      const saved = fromReactFlowGraph({ graphId: graph.graphId, name: graph.name, viewport: graph.viewport, nodes: current.nodes, edges: current.edges })
      expect(saved.nodes.map(node => node.connections)).toEqual(graph.nodes.map(node => node.connections))
    } finally { useRFStore.setState(original) }
  })

  it('普通素材和 Entity 的连线经图序列化、重载、断线和撤销后仍对应原画布节点', () => {
    const original = useRFStore.getState()
    const catalog = useCanvasModelCatalogStore.getState()
    const image = { ...makeNode('photo-node', 0), kind: 'image', source: 'upload', status: {},
      content: { selected_result_id: 'photo-result', results: [{ id: 'photo-result', media_type: 'image', asset_id: 'photo-asset', name: 'photo.png' }] } }
    const entity = { ...makeNode('subject-node', 100), kind: 'entity', source: 'entity', content: { selected_result_id: '', results: [{ id: 'main-result', media_type: 'image' as const, type: 'main' as const, function_type: 'character' as const, asset_id: 'view-asset', http_url: '/view' }] } }
    const video = { ...makeNode('video-node', 200), kind: 'video', source: 'archives' }
    try {
      useCanvasModelCatalogStore.setState({ config: { estimate_parameter_keys: { config: [], calculate: [], other: [] }, version: 'test', generated_at: '', actions: [], capabilities: [], node_types: [],
        selection_slots: { nodes: [], groups: [], single_group: [] }, connection_rules: [
          { source: 'image', target: 'entity', allowed: true }, { source: 'entity', target: 'video', allowed: true },
          { source: 'image', target: 'video', allowed: true },
        ] }, templates: null })
      useRFStore.setState({ nodes: [], edges: [], historyPast: [], historyFuture: [] })
      original.appendImportedNodes(projectCanvasResourceNodes([image, entity, video], []))
      original.onConnect({ source: image.id, target: entity.id, sourceHandle: 'out-image', targetHandle: 'in-entity' })
      original.onConnect({ source: entity.id, target: video.id, sourceHandle: 'out-entity', targetHandle: 'in-any' })
      original.onConnect({ source: image.id, target: video.id, sourceHandle: 'out-image', targetHandle: 'in-any' })
      const edge = useRFStore.getState().edges.find(item => item.source === entity.id)!
      original.onEdgesChange([{ type: 'replace', id: edge.id, item: { ...edge, data: { ...edge.data, role: 'reference_image' } } }])
      original.reorderEdgeForTarget(edge.id, 'left')

      // 使用正式图序列化入口往返，手动 localStorage 保存入口已退役。
      const serializeCurrent = (): CanvasGraph => fromReactFlowGraph({ graphId: 'connections', name: '连接',
        viewport: { x: 0, y: 0, zoom: 1 }, nodes: useRFStore.getState().nodes, edges: useRFStore.getState().edges })
      const saved = serializeCurrent()
      const [savedImage, savedEntity, savedVideo] = saved.nodes
      expect(savedImage.content).toEqual(image.content)
      expect(savedEntity.content).toEqual(entity.content)
      expect(savedImage.connections).toEqual({ incoming: [], outgoing: [
        { id: entity.id, role: 'image', order: 0 }, { id: video.id, role: 'image', order: 0 },
      ] })
      expect(savedEntity.connections).toEqual({ incoming: [{ id: image.id, role: 'image', order: 0 }],
        outgoing: [{ id: video.id, role: 'reference_image', order: 1 }] })
      expect(savedVideo.connections.incoming).toEqual([{ id: image.id, role: 'image', order: 0 }, { id: entity.id, role: 'reference_image', order: 1 }])

      const restored = readCanvasGraph(JSON.parse(JSON.stringify(saved)))
      expect(restored.edges).toHaveLength(3)
      expect(restored.edges).toContainEqual(expect.objectContaining({ source: image.id, target: entity.id, sourceHandle: 'out-image', targetHandle: 'in-entity' }))
      const restoredEdge = restored.edges.find(item => item.source === entity.id)!
      expect(restoredEdge).toMatchObject({ target: video.id, sourceHandle: 'out-entity', targetHandle: 'in-any', data: { role: 'reference_image', order: 1 } })
      original.load(restored, { layout: 'preserve' })
      original.deleteEdge(restoredEdge.id)
      const cut = readCanvasGraph(JSON.parse(JSON.stringify(serializeCurrent())))
      expect(cut.edges).toHaveLength(2)
      expect(cut.nodes[1].data.connections).toEqual({ incoming: [{ id: image.id, role: 'image', order: 0 }], outgoing: [] })
      expect(cut.nodes[2].data.connections).toEqual({ incoming: [{ id: image.id, role: 'image', order: 0 }], outgoing: [] })
      original.undo()
      expect(serializeCurrent().nodes.map(node => node.connections)).toEqual(saved.nodes.map(node => node.connections))
    } finally {
      useRFStore.setState(original)
      useCanvasModelCatalogStore.setState(catalog)
    }
  })

  it('旧 nodes-and-edges 对象不能作为画布图读取', () => {
    expect(() => readCanvasGraph({ nodes: [], edges: [] })).toThrow('不是 canvas-graph v1')
  })

  it('保留媒体主结果、输入输出类型与创建进度，不保存节点端口', () => {
    const graph = fromReactFlowGraph({
      graphId: 'graph-1', name: 'test', viewport: { x: 10, y: 20, zoom: 0.8 },
      previous: { ...makeGraph(), sceneCreationProgress: { step: 2 } },
      nodes: toReactFlowNodes({ ...makeGraph(), nodes: [
        { ...makeNode('image-1', 0), kind: 'image', name: '图像', content: {
          selected_result_id: 'second', results: [{ id: 'first', media_type: 'image' }, { id: 'second', media_type: 'image' }],
        } },
        { ...makeNode('output-1', 300), node_type: 'output', kind: 'io-out', inputs: { types: ['image'] } },
      ] }),
      edges: [{ id: 'control-1', source: 'image-1', sourceHandle: 'out-image', target: 'output-1', targetHandle: 'in-image', data: { connectionType: 'control', role: '', order: null } }],
    })
    expect(graph.sceneCreationProgress).toEqual({ step: 2 })
    expect(graph.nodes.find(node => node.id === 'image-1')?.content.selected_result_id).toBe('second')
    expect(graph.nodes.find(node => node.id === 'image-1')).not.toHaveProperty('ports')
    expect(graph.nodes.find(node => node.id === 'output-1')?.node_type).toBe('output')
    expect(toReactFlowEdges(graph)[0]).toMatchObject({ source: 'image-1', target: 'output-1', data: { role: '', order: null } })
    expect(validateCanvasGraph(graph)).toEqual([])
  })
})


describe('节点尺寸与媒体比例', () => {
  it('文本和媒体按展示规则恢复外框，未编辑时保留已读协议尺寸', () => {
    const graph = makeGraph()
    graph.nodes = ['text', 'image', 'video'].map((kind, index) => ({
      ...makeNode(`fixed-${index}`, index * 500), kind,
      size: { width: 1200, height: 900 },
      inputs: { prompt: '长文本内容'.repeat(2000), nodeWidth: 1200, nodeHeight: 900, textManualSized: true },
    }))
    const projected = toReactFlowNodes(graph)
    expect(projected.map(node => node.style)).toEqual([
      { width: 1200, height: 680 }, { width: undefined, height: undefined },
      { width: undefined, height: undefined },
    ])
    expect(projected.map(node => getNodeSize(node))).toEqual([
      { w: 1200, h: 680 }, { w: 460, h: 360 }, { w: 460, h: 360 },
    ])
    const saved = fromReactFlowGraph({ graphId: graph.graphId, name: graph.name, nodes: projected, edges: [], viewport: graph.viewport, previous: graph })
    expect(saved.nodes.map(node => node.size)).toEqual(graph.nodes.map(node => node.size))
    expect(toReactFlowNodes(saved).map(node => node.style)).toEqual(projected.map(node => node.style))
  })

  it('移动一个节点时不改写另一个节点因展示下限而放大的尺寸', () => {
    const graph = makeGraph()
    graph.nodes = [
      { ...makeNode('moved', 100), size: { width: 460, height: 360 } },
      { ...makeNode('untouched', 400), size: { width: 240, height: 180 } },
    ]
    const projected = toReactFlowNodes(graph)
    projected[0] = { ...projected[0], position: { x: 180, y: 40 } }
    const saved = fromReactFlowGraph({ graphId: graph.graphId, name: graph.name, nodes: projected, edges: [], viewport: graph.viewport, previous: graph })
    expect(saved.nodes.map(node => node.size)).toEqual(graph.nodes.map(node => node.size))
    expect(saved.nodes[0].position).toEqual({ x: 180, y: 40 })
    expect(saved.nodes[1].position).toEqual(graph.nodes[1].position)
  })

  it('文本尺寸限制、拖拽历史和保存重载保留实际外框', () => {
    const graph = makeGraph()
    graph.nodes = [{ ...makeNode('text-size', 0), kind: 'text', size: { width: 10, height: 20 } }]
    const [node] = toReactFlowNodes(graph)
    expect(node.style).toEqual({ width: 280, height: 180 })
    useRFStore.setState({ nodes: [node], edges: [], historyPast: [], historyFuture: [] })
    const change = (width: number, height: number, resizing: boolean) => useRFStore.getState().onNodesChange([
      { id: node.id, type: 'dimensions', dimensions: { width, height }, resizing, setAttributes: true },
    ])
    change(600, 400, true)
    change(620, 440, true)
    change(620, 440, false)
    expect(useRFStore.getState().historyPast).toHaveLength(1)
    useRFStore.getState().undo()
    expect(getNodeSize(useRFStore.getState().nodes[0])).toEqual({ w: 280, h: 180 })
    useRFStore.getState().redo()
    const saved = fromReactFlowGraph({ graphId: graph.graphId, name: graph.name, nodes: useRFStore.getState().nodes, edges: [], viewport: graph.viewport, previous: graph })
    expect(saved.nodes[0].size).toEqual({ width: 620, height: 440 })
    expect(toReactFlowNodes(saved)[0].style).toEqual({ width: 620, height: 440 })
  })
})


describe('schema 结果尺寸', () => {
  it('以选中结果计算比例，切换和保存重载后仍保留资源尺寸', () => {
    const graph = makeGraph()
    graph.nodes = [{ ...makeNode('media', 0), kind: 'image', content: {
      selected_result_id: 'portrait', results: [
        { id: 'landscape', media_type: 'image', url: '/wide.png', width: 1280, height: 720 },
        { id: 'portrait', media_type: 'image', url: '/tall.png', width: 720, height: 1280 },
      ],
    } }]
    const projected = toReactFlowNodes(graph)
    expect(getNodeSize(projected[0]).w).toBe(347)
    expect(getNodeSize(projected[0]).h).toBeCloseTo(30 + 460 * 4 / 3)
    projected[0].data.content = { ...graph.nodes[0].content, selected_result_id: 'landscape' }
    expect(getNodeSize(projected[0])).toEqual({ w: 2 + 460 * 4 / 3, h: 375 })
    const saved = fromReactFlowGraph({ graphId: graph.graphId, name: graph.name, nodes: projected, edges: [], viewport: graph.viewport, previous: graph })
    expect(saved.nodes[0].size).toEqual(graph.nodes[0].size)
    expect(saved.nodes[0].content.results[0]).toMatchObject({ width: 1280, height: 720 })
    expect(getNodeSize(toReactFlowNodes(saved)[0])).toEqual({ w: 2 + 460 * 4 / 3, h: 375 })
  })

  it.each(['image', 'video'] as const)('%s 按当前结果等面积展示，长边至多为 720，不使用保存尺寸', kind => {
    for (const [width, height] of [[1752, 2336], [3061, 1312], [1024, 1024], [4096, 4096], [4000, 1000], [500, 3000]]) {
      const graph = makeGraph()
      graph.nodes = [{ ...makeNode('media', 0), kind, size: { width: 320, height: 208 }, content: {
        selected_result_id: 'result', results: [{ id: 'result', media_type: kind, width, height }],
      } }]
      const { w, h } = getNodeSize(toReactFlowNodes(graph)[0])
      // 内容区域排除 28 高的标题及四周 1px 边框。
      const pictureWidth = w - 2, pictureHeight = h - 30
      expect(pictureWidth / pictureHeight).toBeCloseTo(width / height, 8)
      if (Math.max(width / height, height / width) > (720 / 460) ** 2) {
        expect(Math.max(pictureWidth, pictureHeight)).toBeCloseTo(720)
      } else {
        expect(pictureWidth * pictureHeight).toBeCloseTo(460 ** 2)
      }
    }
  })

  it('缺失或非法结果尺寸不使用外框、生成参数或旧浏览器元数据推测', () => {
    for (const dimensions of [{}, { width: 0, height: 720 }, { width: 1280, height: -1 }, { width: Infinity, height: 720 }, { width: '1280', height: 720 }]) {
      const graph = makeGraph()
      graph.nodes = [{ ...makeNode('media', 0), kind: 'video', size: { width: 1280, height: 720 },
        inputs: { naturalWidth: 1280, naturalHeight: 720, parameters: { width: 1280, height: 720 } },
        content: { selected_result_id: 'video', results: [{ id: 'video', media_type: 'video', url: '/video.mp4', ...dimensions as { width?: number; height?: number } }] },
      }]
      expect(getNodeSize(toReactFlowNodes(graph)[0])).toEqual({ w: 460, h: 358 })
    }
  })
})


it('主结果索引越界时不借用首个结果的资源尺寸', () => {
  const graph = makeGraph()
  graph.nodes = [{ ...makeNode('media', 0), kind: 'video', content: {
    selected_result_id: 'video', results: [{ id: 'video', media_type: 'video', url: '/video.mp4', width: 1280, height: 720 }],
  } }]
  const [node] = toReactFlowNodes(graph)
  expect(getNodeSize(node)).toEqual({ w: 2 + 460 * 4 / 3, h: 375 })
  for (const selectedResultId of [null, '', 'missing']) {
    node.data.content = { ...graph.nodes[0].content, selected_result_id: selectedResultId }
    expect(getNodeSize(node)).toEqual({ w: 460, h: 360 })
  }
})


it.each(['image', 'video'] as const)('%s 的 DOM 实测外框不写入 size，重载继续自然布局', (kind) => {
  const graph = makeGraph()
  graph.nodes = [{ ...makeNode('media', 0), kind, content: {
    selected_result_id: 'media', results: [{ id: 'media', media_type: kind, url: '/media', width: 1280, height: 720 }],
  } }]
  const [node] = toReactFlowNodes(graph)
  node.measured = { width: 320, height: 597 }
  const saved = fromReactFlowGraph({ graphId: graph.graphId, name: graph.name, nodes: [node], edges: [], viewport: graph.viewport, previous: graph })
  expect(saved.nodes[0].size).toEqual(graph.nodes[0].size)
  expect(saved.nodes[0].content.results[0]).toMatchObject({ width: 1280, height: 720 })
  expect(toReactFlowNodes(saved)[0].style).toEqual({ width: undefined, height: undefined })
})

it.each(['image', 'video'])('%s 首次保存也保留原节点尺寸，不采用首次挂载的测量值', (kind) => {
  const graph = makeGraph()
  graph.nodes = [{ ...makeNode('new-media', 0), kind, size: { width: 320, height: 208 } }]
  const [node] = toReactFlowNodes(graph)
  node.measured = { width: 320, height: 359 }
  const saved = fromReactFlowGraph({ graphId: graph.graphId, name: graph.name, nodes: [node], edges: [], viewport: graph.viewport,
    previous: { ...graph, nodes: [] } })
  expect(saved.nodes[0].size).toEqual({ width: 320, height: 208 })
})

it('组内媒体测量不触发组包围调整或改变成员坐标', () => {
  const graph = makeGraph()
  graph.nodes = [
    { ...makeGroupNode('group', 100), status: {}, size: { width: 900, height: 700 } },
    ...['image', 'video'].map((kind, index) => ({ ...makeNode(kind, index * 400), kind, group_id: 'group' })),
  ]
  const original = useRFStore.getState()
  try {
    useRFStore.setState({ nodes: toReactFlowNodes(graph), edges: [], historyPast: [], historyFuture: [] })
    useRFStore.getState().onNodesChange([{ id: 'image', type: 'dimensions', dimensions: { width: 320, height: 359 } }])
    const saved = fromReactFlowGraph({ graphId: graph.graphId, name: graph.name, nodes: useRFStore.getState().nodes,
      edges: [], viewport: graph.viewport, previous: graph })
    expect(saved.nodes).toEqual(graph.nodes)
    expect(useRFStore.getState().historyPast).toHaveLength(0)
  } finally { useRFStore.setState(original) }
})

it.each([false, true])('音频有素材 %s 时统一按 220 高度回读，未编辑时保留已读尺寸字段', hasAudio => {
  const graph = makeGraph()
  graph.nodes = [{ ...makeNode('audio-fixed', 0), kind: 'audio', size: { width: 820, height: 510 } }]
  if (hasAudio) graph.nodes[0].content = { selected_result_id: 'audio', results: [{ id: 'audio', media_type: 'audio', http_url: '/audio.mp3' }] }
  const displayHeight = 220
  const [node] = toReactFlowNodes(graph)
  expect(node.style).toEqual({ width: 460, height: displayHeight })
  node.measured = { width: 600, height: 500 }
  const saved = fromReactFlowGraph({ graphId: graph.graphId, name: graph.name, nodes: [node], edges: [], viewport: graph.viewport, previous: graph })
  expect(saved.nodes[0].size).toEqual({ width: 820, height: 510 })
  expect(toReactFlowNodes(saved)[0].style).toEqual({ width: 460, height: displayHeight })
})


it('分组和输入输出保留协议尺寸，测量和展示属性变化不写入 size', () => {
  const graph = makeGraph()
  graph.nodes = [
    { ...makeGroupNode('group', 0), size: { width: 900, height: 700 } },
    { ...makeNode('input', 400), node_type: 'input', kind: 'input', size: { width: 600, height: 400 } },
    { ...makeNode('output', 600), node_type: 'output', kind: 'output' },
  ]
  const nodes = toReactFlowNodes(graph)
  nodes[0].measured = { width: 360, height: 280 }
  nodes[1].style = undefined
  nodes[2].style = undefined
  nodes[2].width = 120
  const saved = fromReactFlowGraph({ graphId: graph.graphId, name: graph.name, nodes, edges: [], viewport: graph.viewport, previous: graph })
  expect(saved.nodes.map(node => node.size)).toEqual(graph.nodes.map(node => node.size))
  expect(toReactFlowNodes(saved).map(node => node.style)).toEqual(saved.nodes.map(node => node.size))
  nodes[0].style = undefined
  nodes[0].measured = undefined
  expect(getNodeSize(nodes[0])).toEqual({ w: 240, h: 160 })
})

// 图 inputs 是开放的当前业务数据，投影和保存保留正文、模型与嵌套输入。
it('当前模型配置与自定义输入可往返，原始图保持不变', () => {
  const graph = makeGraph()
  const nested = { custom: true }
  graph.nodes[0].inputs = { prompt: '保留正文', model: { id: 'model-a', version: '' }, nested }
  const original = structuredClone(graph)
  const nodes = toReactFlowNodes(graph)
  expect(nodes[0].data.inputs).toEqual(graph.nodes[0].inputs)
  nodes[0].data.inputs = { ...(nodes[0].data.inputs as object), custom: '新增输入' }
  const saved = fromReactFlowGraph({ nodes, edges: toReactFlowEdges(graph), graphId: graph.graphId, name: graph.name, viewport: graph.viewport, previous: graph })
  expect(saved.nodes[0].inputs).toMatchObject({ prompt: '保留正文', custom: '新增输入', model: { id: 'model-a', version: '' }, nested })
  expect(graph).toEqual(original)
})

it('后端节点的未展示字段在投影、局部编辑和保存中保持完整', () => {
  const graph = makeGraph()
  const original = { ...makeNode('media', 100), version: 0, kind: 'image', source: 'archives',
    backendTrace: { batch: 0, approved: false },
    status: { state: 'success', job_id: null, error: null, backendState: { attempt: 0 } },
    inputs: { prompt: '原文', backendInput: { enabled: false } },
    content: { selected_result_id: 'result', backendContent: [], results: [{
      id: 'result', media_type: 'image', asset_id: 'asset', http_url: 'https://example.test/image.png',
      backendResult: { score: 0 },
    }] },
  } as GraphNode
  graph.nodes = [original]
  const [node] = toReactFlowNodes(graph)
  const save = () => fromReactFlowGraph({ nodes: [node], edges: [], graphId: graph.graphId,
    name: graph.name, viewport: graph.viewport, previous: graph }).nodes[0]
  expect(save()).toEqual(original)
  node.data.inputs = { prompt: '编辑后' }
  node.data.content = { selected_result_id: 'result', results: original.content.results }
  expect(save()).toEqual({ ...original, inputs: { ...original.inputs, prompt: '编辑后' } })
  node.data.graphNode = { ...original, content: undefined }
  expect(save).toThrow('原节点缺少保存所需数据')
})

it('连接容器和两端引用的服务端附加字段在保存及编辑连线后保留', () => {
  const graph = connectedGraph()
  graph.nodes[0].connections = { ...graph.nodes[0].connections, backendConnection: { priority: 0 },
    outgoing: [{ ...graph.nodes[0].connections.outgoing[0], backendRef: { enabled: false } }] }
  graph.nodes[1].connections = { ...graph.nodes[1].connections, backendConnection: null,
    incoming: [{ ...graph.nodes[1].connections.incoming[0], backendRef: ['server'] }] }
  expect(validateCanvasGraph(graph)).toEqual([])
  const nodes = toReactFlowNodes(graph)
  const edges = toReactFlowEdges(graph)
  const save = () => fromReactFlowGraph({ nodes, edges, graphId: graph.graphId,
    name: graph.name, viewport: graph.viewport, previous: graph })
  expect(save().nodes.map(node => node.connections)).toEqual(graph.nodes.map(node => node.connections))
  edges[0].data = { ...edges[0].data, role: 'reference' }
  const edited = save()
  expect(edited.nodes[0].connections.outgoing[0]).toEqual({ id: 'b', role: 'reference', order: 0,
    backendRef: { enabled: false } })
  expect(edited.nodes[1].connections.incoming[0]).toEqual({ id: 'a', role: 'reference', order: 0,
    backendRef: ['server'] })
  expect(edited.nodes.map(node => node.connections.backendConnection)).toEqual([{ priority: 0 }, null])
  expect(removeGraphNode(graph, 'b').nodes[0].connections).toEqual({
    incoming: [], outgoing: [], backendConnection: { priority: 0 },
  })
})

it('接口节点缺少必需字段时拒绝投影或保存，不从运行态或旧快照补齐', () => {
  const graph = makeGraph()
  for (const field of ['name', 'kind', 'node_type', 'group_id', 'inputs', 'content', 'status', 'connections', 'position', 'size']) {
    const incomplete = { ...graph.nodes[0] }
    delete incomplete[field]
    expect(() => toReactFlowNodes({ ...graph, nodes: [incomplete] })).toThrow()
    const nodes = toReactFlowNodes(graph)
    nodes[0].data.graphNode = incomplete
    expect(() => fromReactFlowGraph({ nodes, edges: [], graphId: graph.graphId, name: graph.name,
      viewport: graph.viewport, previous: graph })).toThrow()
  }
  const nodes = toReactFlowNodes(graph)
  const save = () => fromReactFlowGraph({ nodes, edges: [], graphId: graph.graphId, name: graph.name, viewport: graph.viewport })
  nodes[0].data.status = 'unknown-state'
  expect(save).toThrow('节点运行状态无效')
  nodes[0].data.status = 'idle'
  delete nodes[0].data.persistedSize
  expect(save).toThrow('节点运行态缺少保存所需数据')
})
