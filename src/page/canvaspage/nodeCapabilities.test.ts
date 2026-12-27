import { submitCanvasJob } from './runner/canvasGeneration'
vi.mock('./runner/canvasGeneration', () => ({ submitCanvasJob: vi.fn(async () => undefined) }))
// 验证节点注册、能力适配、远程任务参数、回写和取消收尾及未支持类型的拒绝行为。
import { readCanvasNodeModel } from './canvasConfigRuntime'
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { getTaskNodeCoreType, getTaskNodeSchema, normalizeTaskNodeKind } from './nodes/taskNodeSchema'
import { useRFStore } from '@/stores/canvasStore'
import { runFlowDag } from '@/page/canvaspage/runner/dag'
import { runNodeRemote } from '@/page/canvaspage/runner/remoteRunner'
import * as taskApi from '@/api/tasks'
import * as canvasResources from './import/canvasResourceNodes'
import type { GraphNode } from './graphDocument'
import { useCanvasModelCatalogStore } from '@/stores/canvasModelCatalogStore'
import type { CanvasConfigData } from '@/api/canvasConfig'
import type { CanvasModel } from '@/api/canvasModels'
import { inferProductionNodeMeta, getNodeProductionMeta } from './productionMeta'
import { decideAnchorToggle } from './nodes/taskNode/anchorToggle'
// 为真实提交入口提供完整的配置模型与能力，避免用旧顶层字段绕过目录校验。
const testModels: CanvasModel[] = [
  { id: 'video-model', name: '视频', node_type: 'video' as const, description: '', tag: '', require_face_audit: false, capabilities: {
    text_to_video: { name: '视频', materials: {}, params: [
      { key: 'duration_seconds', name: "时长", options: [{ name: -1, value: -1 }], default: -1 },
      { key: 'aspect_ratio', name: "画面比例", options: [{ name: 'adaptive', value: 'adaptive' }], default: 'adaptive' },
      { key: 'enable_audio', name: "生成音频", options: [{ name: false, value: false }], default: false },
    ] },
  } },
  { id: 'image-model', name: '图片', node_type: 'image' as const, description: '', tag: '', require_face_audit: false, capabilities: { text_to_image: { name: '图片', materials: {}, params: [] } } },
]
const testConfig = { node_types: [], capabilities: testModels.map(model => ({ id: Object.keys(model.capabilities ?? {})[0], name: model.name, node_type: model.node_type, selector: model.node_type === 'image' ? 'auto' : 'manual', model_list: [model.id], default_model: model, materials: {} })), actions: [], connection_rules: [], selection_slots: { nodes: [], groups: [], single_group: [] } } as unknown as CanvasConfigData
beforeEach(() => useCanvasModelCatalogStore.setState({ config: testConfig, response: { code: 200, message: '', data: { version: '', generated_at: '', models: testModels } } }))
afterEach(() => useCanvasModelCatalogStore.getState().clear())

describe('node capability adapter', () => {
  it.each(['text', 'image', 'video'] as const)('%s 远程入口统一等待 Job 查询', async kind => {
    vi.mocked(submitCanvasJob).mockClear()
    await runNodeRemote('node', () => ({ nodes: [{ id: 'node', data: { kind } }] }))
    expect(submitCanvasJob).toHaveBeenCalledWith(kind, 'node', undefined, { waitForCompletion: true })
  })
  it.each(['text', 'image', 'video', 'audio', 'entity'] as const)('%s 直接查询静态能力并保留类型规范化', kind => {
    expect(getTaskNodeSchema(kind).kind).toBe(kind)
    expect(getTaskNodeSchema(` ${kind} `)).toBe(getTaskNodeSchema(kind))
    expect(getTaskNodeCoreType(` ${kind} `)).toBe(kind === 'entity' ? undefined : kind)
  })

  it.each([undefined, null, '', ' ', 'constructor', '__proto__'])('拒绝空值和原型键 %s，不回退节点类型', kind => {
    expect(normalizeTaskNodeKind(kind)).toBeUndefined()
    expect(getTaskNodeCoreType(kind)).toBeUndefined()
    expect(() => getTaskNodeSchema(kind)).toThrow('未注册的任务节点类型')
  })

  it.each(['imageEdit', 'character', 'tts', 'subtitlealign', 'subflow', 'textToImage', 'texttoimage', 'text_to_image', 'imageFission', 'mosaic', 'composeVideo', 'music', 'sound', 'novelDoc'])('拒绝已删除的 %s 节点，不转换为文本或修改画布', async (kind) => {
    expect(normalizeTaskNodeKind(kind)).toBeUndefined()
    expect(getTaskNodeCoreType(kind)).toBeUndefined()
    expect(inferProductionNodeMeta(kind)).toEqual({})
    expect(decideAnchorToggle({ kind, productionLayer: 'anchors', approvalStatus: 'approved' }).visible).toBe(false)
    expect(() => getTaskNodeSchema(kind)).toThrow('未注册的任务节点类型')
    const before = useRFStore.getState().nodes
    expect(() => useRFStore.getState().addNode('taskNode', undefined, { kind })).toThrow('未注册的任务节点类型')
    expect(() => useRFStore.getState().load({
      nodes: [{ id: 'removed', type: 'taskNode', position: { x: 0, y: 0 }, data: { kind } }], edges: [],
    })).toThrow('未注册的任务节点类型')
    expect(useRFStore.getState().nodes).toBe(before)
    await expect(runFlowDag(1, () => ({
      nodes: [{ id: 'removed', type: 'taskNode', data: { kind } }], edges: [],
    }), () => { throw new Error('不应写入运行状态') })).rejects.toThrow('未注册的任务节点类型')
  })

  it('生产审批只读取当前审批字段，不沿用任务状态中的旧审批值', () => {
    expect(getNodeProductionMeta({ data: { kind: 'image', status: 'approved' } }).approvalStatus).toBeUndefined()
    expect(getNodeProductionMeta({ data: { kind: 'image', approvalStatus: 'approved' } }).approvalStatus).toBe('approved')
  })

  it('未接入的音频节点执行报错，保留已有素材且不制造成功结果', async () => {
    const before = useRFStore.getState()
    const request = vi.spyOn(taskApi, 'runPublicTask')
    useRFStore.setState({ nodes: [{ id: 'audio', type: 'taskNode', selected: true, position: { x: 0, y: 0 },
      data: { connections: { incoming: [], outgoing: [] }, kind: 'audio', audioUrl: '/assets/voice.wav' } }], edges: [] })
    try {
      await useRFStore.getState().runSelected()
      expect(useRFStore.getState().nodes[0].data).toMatchObject({
        status: 'error', lastError: '当前节点不支持远程执行：audio', audioUrl: '/assets/voice.wav',
      })
      expect(useRFStore.getState().nodes[0].data).not.toHaveProperty('lastResult')
      expect(useRFStore.getState().nodes[0].data).not.toHaveProperty('audioResults')
      expect(request).not.toHaveBeenCalled()
    } finally { request.mockRestore(); useRFStore.setState(before) }
  })

  it.each(['提交前', '开始轮询前', '结果回写前'])('图片任务在%s取消时只收尾一次', async phase => {
    const request = vi.spyOn(taskApi, 'runPublicTask').mockResolvedValue({ result: {
      id: 'job', kind: 'image_edit', status: phase === '开始轮询前' ? 'queued' : 'succeeded', assets: [], raw: {},
    } })
    const endRunToken = vi.fn()
    const setNodeStatus = vi.fn()
    try {
      await runNodeRemote('image', () => ({
        nodes: [{ id: 'image', data: { kind: 'image', taskKind: 'image_edit', prompt: '调整亮度',
          inputs: { model: { id: 'image-model' }, parameters: { resolution: '1K' } } } }],
        edges: [], setNodeStatus, appendLog: vi.fn(), beginRunToken: () => '', endRunToken,
        // 后两个分支在提交完成后取消，分别覆盖排队回执和直接完成回执。
        isCanceled: () => phase === '提交前' || request.mock.calls.length > 0,
      }))
      expect(request).toHaveBeenCalledTimes(phase === '提交前' ? 0 : 1)
      if (phase !== '提交前') {
        const extras = request.mock.calls[0][0].request.extras
        expect(extras).not.toHaveProperty('imageSize')
        expect(extras).toMatchObject({ modelKey: 'image-model', imageResolution: '1K', modelParameters: { resolution: '1K' } })
      }
      expect(setNodeStatus).toHaveBeenLastCalledWith('image', 'error', { lastError: '任务已取消' })
      expect(endRunToken).toHaveBeenCalledOnce()
      expect(endRunToken).toHaveBeenCalledWith('image')
    } finally { request.mockRestore() }
  })

  it.each(['queued', 'succeeded'] as const)('视频任务 %s 保留原始参数和参考图顺序，回写和收尾各一次', async status => {
    const parameters = { duration_seconds: -1, aspect_ratio: 'adaptive', resolution: '1080p' }
    const inputs = { model: { id: 'video-model' }, parameters, orientation: 'landscape', returnLastFrame: false }
    const referenceImages = ['https://example.test/b.jpg', 'https://example.test/a.jpg']
    const result: taskApi.TaskResultDto = { id: 'job', kind: 'image_to_video', status: 'succeeded',
      assets: [{ type: 'video', url: 'https://example.test/video.mp4', assetId: 'asset' }], raw: {} }
    const node: GraphNode = { id: 'video', version: 1, node_type: 'task', kind: 'video', source: 'generate', name: '视频', group_id: null,
      position: { x: 10, y: 20 }, size: { width: 460, height: 300 }, connections: { incoming: [], outgoing: [] },
      status: { state: 'success', job_id: 'job', error: null }, inputs,
      content: { selected_result_id: 'r', results: [{ id: 'r', media_type: 'video', asset_id: 'asset' }] } }
    const request = vi.spyOn(taskApi, 'runPublicTask').mockResolvedValue({ result: { ...result, status } })
    const poll = vi.spyOn(taskApi, 'fetchPublicTaskResult').mockResolvedValue({ result })
    const convert = vi.spyOn(canvasResources, 'convertTaskNode').mockResolvedValue(node)
    const replaceNodeFromServer = vi.fn()
    const endRunToken = vi.fn()
    try {
      await runNodeRemote(node.id, () => ({
        nodes: [{ id: node.id, data: { kind: 'video', taskKind: 'image_edit', prompt: '镜头运动', inputs, referenceImages } }],
        edges: [], appendLog: vi.fn(), setNodeStatus: vi.fn(), beginRunToken: () => '', isCanceled: () => false,
        replaceNodeFromServer, endRunToken,
      }))
      expect(request.mock.calls[0][0].request.extras).toEqual({
        nodeId: 'video', nodeKind: 'video', modelAlias: 'video-model', aspectRatio: 'adaptive', awaitResult: false,
        returnLastFrame: false, resolution: '1080p', referenceImages, durationSeconds: -1, modelParameters: parameters,
      })
      expect(poll).toHaveBeenCalledTimes(status === 'queued' ? 1 : 0)
      expect(convert).toHaveBeenCalledWith('video', ['asset'], 'video')
      expect(replaceNodeFromServer).toHaveBeenCalledOnce()
      expect(replaceNodeFromServer).toHaveBeenCalledWith(node)
      expect(endRunToken).toHaveBeenCalledOnce()
    } finally {
      request.mockRestore()
      poll.mockRestore()
      convert.mockRestore()
    }
  })

  it('远程执行拒绝未注册节点，不回退聊天请求', async () => {
    const request = vi.spyOn(taskApi, 'runPublicTask')
    const setNodeStatus = vi.fn()
    try {
      await runNodeRemote('removed', () => ({
        nodes: [{ id: 'removed', data: { kind: 'removed-kind', prompt: '测试内容' } }],
        setNodeStatus, appendLog: vi.fn(), isCanceled: () => true,
      }))
      expect(setNodeStatus).toHaveBeenCalledWith('removed', 'error', expect.objectContaining({ lastError: '未注册的任务节点类型：removed-kind' }))
      expect(request).not.toHaveBeenCalled()
    } finally { request.mockRestore() }
  })

  it('缺少规范模型输入时不读取旧模型别名，不补默认模型', () => {
    expect(readCanvasNodeModel({ modelAlias: 'old-video-model', modelKey: 'old-video-model' })).toBe('')
    expect(readCanvasNodeModel({ inputs: { model: { id: 'selected' } }, modelAlias: 'old' })).toBe('selected')
  })

  it('图片正文补丁保留当前配置，并允许显式清空正文', () => {
    const before = useRFStore.getState()
    try {
      for (const update of ['updateNodeData', 'patchNodeDataWithoutHistory'] as const) {
        useRFStore.setState({ nodes: [{ id: 'image', type: 'taskNode', position: { x: 0, y: 0 },
          data: { connections: { incoming: [], outgoing: [] }, kind: 'image', prompt: '初始正文', modelParameters: { size: '1K' } } }], edges: [] })
        useRFStore.getState()[update]('image', { prompt: '新正文' })
        expect(useRFStore.getState().nodes[0].data).toEqual({ kind: 'image', prompt: '新正文', modelParameters: { size: '1K' }, connections: { incoming: [], outgoing: [] } })
        useRFStore.getState()[update]('image', { prompt: '' })
        expect(useRFStore.getState().nodes[0].data.prompt).toBe('')
      }
    } finally { useRFStore.setState(before) }
  })

})
