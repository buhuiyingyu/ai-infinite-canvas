// 验证三份画布配置只在初始化加载一次，并在用户切换与失败重试时更新内存状态。
import { afterEach, describe, expect, it, vi } from 'vitest'
import { getCanvasModels, type CanvasModelsResponse } from '@/api/canvasModels'
import { getCanvasConfig, getCanvasNodeTemplates, type CanvasNodeTemplatesData } from '@/api/canvasConfig'
import { useCanvasModelCatalogStore } from './canvasModelCatalogStore'

vi.mock('@/api/canvasModels', () => ({ getCanvasModels: vi.fn() }))
vi.mock('@/api/canvasConfig', () => ({ getCanvasConfig: vi.fn(), getCanvasNodeTemplates: vi.fn() }))

const response: CanvasModelsResponse = {
  code: 200,
  message: '请求成功',
  data: { version: 'v1', generated_at: '2026-11-02', models: [
    { id: 'image-demo', name: '图片示例', description: '', tag: '', require_face_audit: false, node_type: 'image', capabilities: { text_to_image: { name: '文生图', params: [], materials: {} } } },
    { id: 'video-demo', name: '视频示例', description: '', tag: '', require_face_audit: false, node_type: 'video', capabilities: {} },
  ] },
}

const configResponse = { code: 200, message: '请求成功', data: {
  estimate_parameter_keys: { config: [], calculate: [], other: [] }, version: 'config-v2', generated_at: '',
  node_types: [{ id: 'image', name: '图片', description: '', icon: '', canvas_available: true, default_capability: 'text_to_image', default_model: response.data.models[0], model_list: ['image-demo'], slots: { try: [], toolbar: [] } }],
  selection_slots: { nodes: [], groups: [], single_group: [] }, connection_rules: [],
  capabilities: [{ id: 'text_to_image', name: '文生图', node_type: 'image', selector: 'manual', default_model: response.data.models[0], model_list: ['image-demo'], materials: {} }],
  actions: [],
} } as Awaited<ReturnType<typeof getCanvasConfig>>

// 为状态测试提供六种完整模板入口，节点空值不影响目录加载。
function makeTemplate(kind: 'text' | 'image' | 'video' | 'audio' | 'entity' | 'group') {
  return { nodes: [{
    id: '', version: 0, node_type: kind === 'group' ? 'group' as const : 'task' as const, kind, name: '', group_id: null,
    position: { x: 0, y: 0 }, size: { width: 0, height: 0 }, status: { state: 'idle', job_id: null, error: null },
    connections: { incoming: [], outgoing: [] }, inputs: {}, content: { selected_result_id: '', results: [] },
  }] as CanvasNodeTemplatesData['templates']['image']['nodes'] }
}
const templatesResponse = { code: 200, message: '请求成功', data: { templates: {
  text: makeTemplate('text'), image: makeTemplate('image'), video: makeTemplate('video'), audio: makeTemplate('audio'), entity: makeTemplate('entity'), group: { group_data: { ...makeTemplate('group').nodes[0], source: '' }, nodes: makeTemplate('text').nodes },
} } }

// 每例重置请求结果；三个接口的版本值彼此独立。
function mockConfigRequests(): void {
  vi.mocked(getCanvasConfig).mockResolvedValue(configResponse)
  vi.mocked(getCanvasNodeTemplates).mockResolvedValue(templatesResponse)
}

afterEach(() => {
  useCanvasModelCatalogStore.getState().clear()
  vi.clearAllMocks()
})

describe('画布模型目录状态', () => {
  it('HTTP 成功但业务码为 503 时保留错误信息，不发布配置', async () => {
    mockConfigRequests()
    vi.mocked(getCanvasModels).mockResolvedValue({ ...response, code: 503, message: '模型审核配置缺失' })
    await useCanvasModelCatalogStore.getState().loadForUser('user-a')
    expect(useCanvasModelCatalogStore.getState()).toMatchObject({ status: 'error', response: null, error: '模型审核配置缺失' })
  })

  it('同一用户重复初始化仅请求一次，三个接口版本不同仍可加载', async () => {
    mockConfigRequests()
    vi.mocked(getCanvasModels).mockResolvedValue(response)
    const store = useCanvasModelCatalogStore.getState()
    await Promise.all([store.loadForUser('user-a'), store.loadForUser('user-a')])
    await store.loadForUser('user-a')
    expect(getCanvasModels).toHaveBeenCalledTimes(1)
    expect(getCanvasConfig).toHaveBeenCalledTimes(1)
    expect(getCanvasNodeTemplates).toHaveBeenCalledTimes(1)
    expect(useCanvasModelCatalogStore.getState().response).toBe(response)
    expect(useCanvasModelCatalogStore.getState().status).toBe('ready')
  })

  it('失败不重试，重复初始化不再请求；切换用户仍可加载', async () => {
    mockConfigRequests()
    vi.mocked(getCanvasModels).mockRejectedValueOnce(new Error('网络失败')).mockResolvedValueOnce(response)
    await useCanvasModelCatalogStore.getState().loadForUser('user-a')
    await useCanvasModelCatalogStore.getState().loadForUser('user-a')
    expect(getCanvasModels).toHaveBeenCalledTimes(1)
    expect(useCanvasModelCatalogStore.getState().status).toBe('error')
    await useCanvasModelCatalogStore.getState().loadForUser('user-b')
    expect(useCanvasModelCatalogStore.getState().response).toBe(response)
  })

  it('成功响应原样接收，不补缺失字段或执行跨接口业务校验', async () => {
    mockConfigRequests()
    const raw = structuredClone(response)
    Reflect.deleteProperty(raw.data.models[0], 'require_face_audit')
    vi.mocked(getCanvasModels).mockResolvedValue(raw)
    await useCanvasModelCatalogStore.getState().loadForUser('user-a')
    expect(useCanvasModelCatalogStore.getState().response).toBe(raw)
    expect(useCanvasModelCatalogStore.getState().response?.data.models[0]).not.toHaveProperty('require_face_audit')
  })

  it.each(['models', 'config', 'templates'])('%s 接口返回 HTML 字符串时清空三份配置并进入错误状态', async (endpoint) => {
    mockConfigRequests()
    vi.mocked(getCanvasModels).mockResolvedValue(response)
    if (endpoint === 'models') {
      vi.mocked(getCanvasModels).mockResolvedValueOnce('<html></html>' as unknown as CanvasModelsResponse)
    } else if (endpoint === 'config') {
      vi.mocked(getCanvasConfig).mockResolvedValueOnce('<html></html>' as unknown as Awaited<ReturnType<typeof getCanvasConfig>>)
    } else {
      vi.mocked(getCanvasNodeTemplates).mockResolvedValueOnce('<html></html>' as unknown as Awaited<ReturnType<typeof getCanvasNodeTemplates>>)
    }
    await useCanvasModelCatalogStore.getState().loadForUser('user-a')
    expect(useCanvasModelCatalogStore.getState()).toMatchObject({ response: null, config: null, templates: null, status: 'error', error: '画布配置加载失败' })
  })

  it('切换用户后忽略旧用户较晚返回的目录', async () => {
    mockConfigRequests()
    let resolveOld: (value: CanvasModelsResponse) => void = () => {}
    vi.mocked(getCanvasModels)
      .mockImplementationOnce(() => new Promise((resolve) => { resolveOld = resolve }))
      .mockResolvedValueOnce(response)
    const oldRequest = useCanvasModelCatalogStore.getState().loadForUser('user-a')
    await useCanvasModelCatalogStore.getState().loadForUser('user-b')
    resolveOld({ ...response, data: { ...response.data, models: [{ ...response.data.models[0], name: '旧用户模型' }] } })
    await oldRequest
    expect(useCanvasModelCatalogStore.getState().response).toBe(response)
    expect(useCanvasModelCatalogStore.getState().userId).toBe('user-b')
  })
})
