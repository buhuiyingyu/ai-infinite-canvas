// @vitest-environment jsdom
// 验证节点模型、模式和参数的显隐及选择，确保隐藏入口不影响自动补选和参数保留。
import { act } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { getCanvasModels, type CanvasModel } from '@/api/canvasModels'
import type { CanvasConfigData } from '@/api/canvasConfig'
import { useRFStore } from '@/stores/canvasStore'
import { useCanvasModelCatalogStore } from '@/stores/canvasModelCatalogStore'
import { CanvasNodeGenerationControls } from './CanvasNodeGenerationControls'
import { CanvasNodeModelControls } from './CanvasNodeModelControls'
import { buildCanvasModelSelectionPatch, buildTaskNodeDefaults, type CanvasConfigBundle } from '../canvasConfigRuntime'
import { buildChatGenerationOptions } from '../chat/chatGenerationOptions'

vi.mock('@/api/canvasModels', () => ({ getCanvasModels: vi.fn(() => new Promise(() => {})) }))

afterEach(() => {
  useCanvasModelCatalogStore.getState().clear()
  vi.clearAllMocks()
})

describe('节点模型选择入口', () => {
  it.each(['frames', 'missing', 'disabled'])('节点切换模型从 %s 保留或顺序补选模式，参数和保存输入同时更新', async currentKey => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    const available = { name: '首尾帧', materials: { image: { min: 1, max: 2 } } }
    const first: CanvasModel = { id: 'first', name: '原模型', node_type: 'video', description: '', require_face_audit: false,
      capabilities: { [currentKey]: available } }
    const target: CanvasModel = { ...first, id: 'target', name: '目标模型', capabilities: {
      disabled: { name: '文生视频', materials: {} },
      frames: { ...available, params: [{ key: 'duration_seconds', name: '时长', options: [{ name: 8, value: 8 }], default: 8 },
        { key: 'enable_audio', name: '声音', options: [{ name: '静音', value: false }], default: true, fixed: false }] },
      multi_reference_to_video: { ...available, name: '全能参考', params: [] },
    } }
    const blocked: CanvasModel = { ...target, id: 'blocked', name: '不可用模型', capabilities: { disabled: target.capabilities!.disabled } }
    useCanvasModelCatalogStore.setState({ status: 'ready', response: { code: 200, message: '', data: { version: '', generated_at: '', models: [first, target, blocked] } } })
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)
    const onSelectionChange = vi.fn()
    try {
      await act(async () => root.render(<CanvasNodeModelControls nodeType="video" materialCounts={{ image: 1, video: 0, audio: 0, total: 1 }}
        selection={{ modelId: first.id, capabilityKey: currentKey, parameterValues: { duration_seconds: 10, old_only: true } }} onSelectionChange={onSelectionChange} />))
      await act(async () => (container.querySelector('[aria-label^="选择模型"]') as HTMLElement).click())
      const blockedOption = Array.from(document.querySelectorAll('[role="menuitemradio"]')).find(item => item.textContent?.includes('不可用模型')) as HTMLElement
      expect(blockedOption.getAttribute('aria-disabled')).toBe('true')
      await act(async () => blockedOption.click())
      expect(onSelectionChange).not.toHaveBeenCalled()
      const option = Array.from(document.querySelectorAll('[role="menuitemradio"]')).find(item => item.textContent?.includes('目标模型')) as HTMLElement
      await act(async () => option.click())
      expect(onSelectionChange).toHaveBeenCalledTimes(1)
      expect(onSelectionChange).toHaveBeenCalledWith({ modelId: 'target', capabilityKey: 'frames', parameterValues: { duration_seconds: 8, enable_audio: false } })
      const selection = onSelectionChange.mock.calls[0][0]
      const patch = buildCanvasModelSelectionPatch('video', selection, { models: [first, target] } as CanvasConfigBundle,
        { model: { id: 'first', version: 'original' }, capability: currentKey, prompt: '保留提示词', parameters: { old_only: true } })
      expect(JSON.parse(JSON.stringify(patch)).inputs).toEqual({ model: { id: 'target', version: 'original' }, capability: 'frames', prompt: '保留提示词',
        parameters: { duration_seconds: 8, enable_audio: false } })
      await act(async () => root.render(<CanvasNodeModelControls nodeType="video" materialCounts={{ image: 1, video: 0, audio: 0, total: 1 }}
        selection={{ ...selection, parameterValues: { duration_seconds: 12, enable_audio: false } }} onSelectionChange={onSelectionChange} />))
      await act(async () => (container.querySelector('[aria-label^="选择模型"]') as HTMLElement).click())
      const selected = Array.from(document.querySelectorAll('[role="menuitemradio"]')).find(item => item.textContent?.includes('目标模型')) as HTMLElement
      await act(async () => selected.click())
      expect(onSelectionChange).toHaveBeenCalledTimes(1)
    } finally {
      await act(async () => root.unmount())
      container.remove()
      vi.unstubAllGlobals()
    }
  })

  it('切换视频模式选中接口默认与固定参数，并保留数字和布尔类型', async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    const model: CanvasModel = { id: 'video-model', name: '视频模型', description: '', node_type: 'video', require_face_audit: false,
      capabilities: { video_extension: { name: '视频延长', materials: { video: { min: 1, max: 3 } }, params: [
        { key: 'duration_seconds', name: "时长", options: [{ name: 5, value: 5 }, { name: 8, value: 8 }], default: -1 },
        { key: 'enable_audio', name: "生成音频", options: [], default: true, fixed: false },
      ] }, text_to_video: { name: '文生视频', materials: { image: { min: 0, max: 2 } }, params: [] } } }
    useCanvasModelCatalogStore.setState({ status: 'ready', response: { code: 200, message: '请求成功', data: { version: 'v1', generated_at: '', models: [model] } } })
    const onSelectionChange = vi.fn()
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)
    try {
      await act(async () => root.render(<CanvasNodeModelControls nodeType="video" materialCounts={{ image: 0, video: 1, audio: 0, total: 1 }} selection={{ modelId: model.id, capabilityKey: '', parameterValues: {} }}
        onSelectionChange={onSelectionChange} />))
      await act(async () => (container.querySelector('[aria-label^="选择能力"]') as HTMLElement).click())
      const option = Array.from(document.querySelectorAll('[role="menuitemradio"]')).find(item => item.textContent?.includes('视频延长')) as HTMLElement
      const otherOption = Array.from(document.querySelectorAll('[role="menuitemradio"]')).find(item => item.textContent?.includes('文生视频')) as HTMLElement
      expect(option.textContent).toBe('视频延长')
      expect(otherOption.textContent).toBe('文生视频')
      expect(option.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true')
      expect(otherOption.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true')
      expect(otherOption.getAttribute('aria-disabled')).toBe('true')
      await act(async () => otherOption.click())
      expect(onSelectionChange).not.toHaveBeenCalled()
      await act(async () => option.click())
      expect(onSelectionChange).toHaveBeenCalledWith({ modelId: model.id, capabilityKey: 'video_extension', parameterValues: { duration_seconds: -1, enable_audio: false } })
      await act(async () => root.render(<CanvasNodeModelControls nodeType="video" materialCounts={{ image: 0, video: 1, audio: 0, total: 1 }} selection={onSelectionChange.mock.calls[0][0]} onSelectionChange={onSelectionChange} />))
      await act(async () => (container.querySelector('[aria-label^="选择能力"]') as HTMLElement).click())
      const menu = document.querySelector('[data-slot="dropdown-menu-content"]')
      expect(menu?.textContent).toContain('视频延长')
      expect(menu?.textContent).toContain('视频生成模式')
      expect(menu?.textContent).not.toContain('添加参考素材后可使用更多模式')
      expect(menu?.textContent).not.toContain('素材限制：')
      expect(menu?.querySelector('[data-slot="dropdown-menu-separator"]')).toBeNull()
      const selectedOption = Array.from(menu?.querySelectorAll('[role="menuitemradio"]') ?? []).find(item => item.textContent?.includes('视频延长'))
      expect(selectedOption?.hasAttribute('data-checked')).toBe(true)
      expect(menu?.querySelector('[data-slot="dropdown-menu-radio-group"]')?.className).toContain('space-y-0.5')
      expect(menu?.className).toContain('canvas-capability-popup')
      expect(selectedOption?.className).toContain('[&_[data-slot=dropdown-menu-radio-item-indicator]]:hidden')
      const patch = buildCanvasModelSelectionPatch('video', onSelectionChange.mock.calls[0][0], { models: [model] } as CanvasConfigBundle,
        { model: { id: model.id }, capability: '', parameters: {} })
      expect(patch.inputs).toMatchObject({ capability: 'video_extension', parameters: { duration_seconds: -1, enable_audio: false } })
    } finally {
      await act(async () => root.unmount())
      container.remove()
      vi.unstubAllGlobals()
    }
  })

  const textModel: CanvasModel = { id: 'text', name: '文本模型', description: '', node_type: 'text', capabilities: {
    text_generate: { name: '生成文本', materials: {}, params: [
      { key: 'length', name: '长度', default: 100, options: [{ name: '短', value: 100 }, { name: '长', value: 200 }] },
    ] },
    rewrite: { name: '改写', materials: {} },
  } }

  it.each([0, 1])('目录中有 %i 个文本模型时不渲染模型、模式、参数或空提示', count => {
    // 其他节点的模型不计入文本模型数量，即使唯一文本模型支持多个模式也隐藏整组入口。
    const models: CanvasModel[] = [{ id: 'image', name: '图片模型', description: '', node_type: 'image' }]
    if (count === 1) models.push(textModel)
    useCanvasModelCatalogStore.setState({ status: 'ready', response: { code: 200, message: '', data: { version: '', generated_at: '', models } } })
    const container = document.createElement('div')
    const root = createRoot(container)
    const onSelectionChange = vi.fn()
    try {
      flushSync(() => root.render(<CanvasNodeModelControls nodeType="text" selection={{ modelId: textModel.id, capabilityKey: 'text_generate', parameterValues: { length: 200 } }} onSelectionChange={onSelectionChange} />))
      expect(container.firstChild).toBeNull()
      expect(onSelectionChange).not.toHaveBeenCalled()
    } finally {
      flushSync(() => root.unmount())
    }
  })

  it('单个文本模型隐藏控件后仍自动补选模式，目录变化不重置已有参数', async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    const before = useRFStore.getState()
    const model = textModel
    const response = { code: 200, message: '', data: { version: '', generated_at: '', models: [model] } }
    useCanvasModelCatalogStore.setState({ status: 'ready', config: { node_types: [] } as unknown as CanvasConfigBundle['config'],
      templates: { templates: {} } as CanvasConfigBundle['templates'], response })
    useRFStore.setState({ edges: [], nodes: [
      { id: 'target', type: 'taskNode', position: { x: 0, y: 0 }, data: { kind: 'text', inputs: { model: { id: '', version: 'original' }, prompt: '写脚本' } } },
    ] })
    const container = document.createElement('div')
    const root = createRoot(container)
    try {
      await act(async () => root.render(<CanvasNodeGenerationControls nodeId="target" nodeType="text" disabled={false} />))
      expect(container.querySelector('button')).toBeNull()
      const inputs = { model: { id: model.id, version: 'original' }, prompt: '写脚本', capability: 'text_generate', parameters: { length: 100 } }
      expect(useRFStore.getState().nodes[0].data.inputs).toEqual(inputs)

      // 目录增减只切换入口显隐，已选组合仍可用时应保留用户改过的参数。
      const saved = { ...inputs, parameters: { length: 200 } }
      await act(async () => useRFStore.getState().updateNodeData('target', { inputs: saved }))
      await act(async () => useCanvasModelCatalogStore.setState({ response: {
        ...response, data: { ...response.data, models: [model, { ...model, id: 'other' }] },
      } }))
      expect(container.querySelector('[aria-label^="选择模型"]')).not.toBeNull()
      expect(container.querySelector('[aria-label^="选择能力"]')).not.toBeNull()
      expect(container.querySelector('[aria-label^="生成参数"]')).not.toBeNull()
      await act(async () => useCanvasModelCatalogStore.setState({ response }))
      expect(container.querySelector('button')).toBeNull()
      expect(useRFStore.getState().nodes[0].data.inputs).toEqual(saved)
    } finally {
      await act(async () => root.unmount())
      useRFStore.setState(before)
      vi.unstubAllGlobals()
    }
  })

  it.each([undefined, null, []])('多个文本模型下模式参数为 %j 时仍可选择模式，不新建参数层', async (params) => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    const model: CanvasModel = { id: 'google-gemini-3.8-flash', name: 'Gemini 3.8 Flash', description: '', node_type: 'text', require_face_audit: false,
      capabilities: { text_generate: { name: '生成文本', ...(params === undefined ? {} : { params }), materials: {} } } }
    const input = { model: { id: model.id, version: '' }, prompt: '生成文本' }
    const models = [model, { ...model, id: 'another-text', name: '另一文本模型' }]
    useCanvasModelCatalogStore.setState({ status: 'ready', response: { code: 200, message: '请求成功', data: { version: 'v1', generated_at: '', models } } })
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)
    const onSelectionChange = vi.fn()
    try {
      await act(async () => root.render(<CanvasNodeModelControls nodeType="text" selection={{ modelId: model.id, capabilityKey: '', parameterValues: {} }} onSelectionChange={onSelectionChange} />))
      await act(async () => (container.querySelector('[aria-label^="选择能力"]') as HTMLElement).click())
      const option = Array.from(document.querySelectorAll('[role="menuitemradio"]')).find(item => item.textContent?.includes('生成文本')) as HTMLElement
      await act(async () => option.click())
      const selection = onSelectionChange.mock.calls[0][0]
      const patch = buildCanvasModelSelectionPatch('text', selection, { models } as CanvasConfigBundle, input)
      expect(patch.inputs).toEqual({ ...input, capability: 'text_generate' })
      expect(patch.inputs).not.toHaveProperty('parameters')
      await act(async () => root.render(<CanvasNodeModelControls nodeType="text" selection={selection} onSelectionChange={onSelectionChange} />))
      expect(container.querySelector('[aria-label^="选择能力"]')?.textContent).toContain('生成文本')
      expect(container.querySelector('[aria-label^="生成参数"]')).toBeNull()
    } finally {
      await act(async () => root.unmount())
      container.remove()
      vi.unstubAllGlobals()
    }
  })

  it.each([undefined, null, []])('图片根层参数为 %j 时只展示模型入口', (params) => {
    const model: CanvasModel = { id: 'image', name: '图片模型', description: '', node_type: 'image', require_face_audit: false, ...(params === undefined ? {} : { params }) }
    useCanvasModelCatalogStore.setState({ status: 'ready', response: { code: 200, message: '', data: { version: '', generated_at: '', models: [model] } } })
    const container = document.createElement('div')
    const root = createRoot(container)
    try {
      flushSync(() => root.render(<CanvasNodeModelControls nodeType="image" selection={{ modelId: model.id, capabilityKey: '', parameterValues: {} }} onSelectionChange={vi.fn()} />))
      expect(container.querySelectorAll('button')).toHaveLength(1)
      expect(container.querySelector('[aria-label^="生成参数"]')).toBeNull()
    } finally {
      flushSync(() => root.unmount())
    }
  })

  it('图片模型菜单展示目录图标、亮点与说明，切换后仅将模型标识和根层参数写入节点', async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    const first: CanvasModel = { id: 'image-a', name: '旧图片模型', description: '', icon: '/a.svg', highlights: '', node_type: 'image', require_face_audit: false }
    const next: CanvasModel = { ...first, id: 'image-b', name: '新图片模型', icon: '/b.svg', highlights: '最高4K', tag: 'New', description: '支持图片编辑', params: [
      { key: 'resolution', name: "分辨率", options: [{ name: '1K', value: '1K' }, { name: '2K', value: '2K' }], default: '2K' },
      { key: 'aspect_ratio', name: "画面比例", options: [{ name: '1:1', value: '1:1' }, { name: '16:9', value: '16:9' }], default: '16:9', fixed: '1:1' },
    ] }
    useCanvasModelCatalogStore.setState({ status: 'ready', response: { code: 200, message: '', data: { version: '', generated_at: '', models: [first, next] } } })
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)
    const onSelectionChange = vi.fn()
    try {
      await act(async () => root.render(<CanvasNodeModelControls nodeType="image" selection={{ modelId: first.id, capabilityKey: '', parameterValues: {} }} onSelectionChange={onSelectionChange} />))
      expect(container.querySelector('[aria-label^="选择模型"] img')?.getAttribute('src')).toBe(first.icon)
      await act(async () => (container.querySelector('[aria-label^="选择模型"]') as HTMLElement).click())
      const option = Array.from(document.querySelectorAll('[role="menuitemradio"]')).find(item => item.textContent?.includes('新图片模型')) as HTMLElement
      expect(option.querySelector('img')?.getAttribute('src')).toBe(next.icon)
      expect(option.textContent).toContain(next.highlights)
      expect(option.textContent).toContain(next.tag)
      expect(option.textContent).toContain(next.description)
      await act(async () => option.click())
      const selection = onSelectionChange.mock.calls[0][0]
      expect(selection).toEqual({ modelId: next.id, capabilityKey: '', parameterValues: { resolution: '2K', aspect_ratio: '1:1' } })
      const patch = buildCanvasModelSelectionPatch('image', selection, { models: [first, next] } as CanvasConfigBundle, { model: { id: first.id } })
      expect(patch.inputs).toEqual({ model: { id: next.id }, parameters: { resolution: '2K', aspect_ratio: '1:1' } })
      await act(async () => root.render(<CanvasNodeModelControls nodeType="image" selection={selection} onSelectionChange={onSelectionChange} />))
      expect(container.querySelector('[aria-label^="选择模型"] img')?.getAttribute('src')).toBe(next.icon)
      expect(container.querySelector('[aria-label^="生成参数"]')?.textContent).toContain('2K·1:1')
      await act(async () => (container.querySelector('[aria-label^="选择模型"]') as HTMLElement).click())
      const selectedOption = Array.from(document.querySelectorAll('[role="menuitemradio"]')).find(item => item.textContent?.includes('新图片模型'))
      expect(selectedOption?.hasAttribute('data-checked')).toBe(true)
      expect(selectedOption?.getAttribute('aria-checked')).toBe('true')
    } finally {
      await act(async () => root.unmount())
      container.remove()
      vi.unstubAllGlobals()
    }
  })

  it('目录尚未返回时不展示模型操作入口', () => {
    for (const nodeType of ['text', 'image', 'video', 'audio'] as const) {
      const container = document.createElement('div')
      document.body.append(container)
      const root = createRoot(container)
      flushSync(() => root.render(<CanvasNodeModelControls nodeType={nodeType} selection={{ modelId: '', capabilityKey: '', parameterValues: {} }} onSelectionChange={vi.fn()} />))
      expect(container.querySelectorAll('button')).toHaveLength(0)
      flushSync(() => root.unmount())
      container.remove()
    }
    expect(getCanvasModels).not.toHaveBeenCalled()
  })

  it('按节点类型读取共享目录，挂载多个节点不请求接口', () => {
    const models: CanvasModel[] = [
      { id: 'text-demo', name: '文本示例', description: '', tag: '', require_face_audit: false, node_type: 'text', capabilities: { text_generate: { name: '生成文本', params: [], materials: {} } } },
      { id: 'image-demo', name: '图片示例', description: '', tag: '', require_face_audit: false, node_type: 'image', capabilities: { text_to_image: { name: '文生图', params: [], materials: {} } } },
      { id: 'video-demo', name: '视频示例', description: '', tag: '', require_face_audit: false, node_type: 'video', capabilities: {} },
      { id: 'text-other', name: '另一文本模型', description: '', node_type: 'text', materials: { image: { min: 1 } } },
    ]
    useCanvasModelCatalogStore.setState({
      status: 'ready',
      response: { code: 200, message: '请求成功', data: { version: 'v1', generated_at: '2026-11-02', models } },
      config: { estimate_parameter_keys: { config: [], calculate: [], other: [] }, version: 'v1', generated_at: '', node_types: [
        { id: 'text', name: '文本', description: '', icon: '', canvas_available: true, default_capability: 'text_generate', default_model: models[0], model_list: [], slots: { try: [], toolbar: [] } },
        { id: 'image', name: '图片', description: '', icon: '', canvas_available: true, default_capability: 'text_to_image', default_model: models[1], model_list: ['image-demo'], slots: { try: [], toolbar: [] } },
        { id: 'video', name: '视频', description: '', icon: '', canvas_available: true, default_capability: 'text_to_video', default_model: models[2], model_list: ['video-demo'], slots: { try: [], toolbar: [] } },
      ], capabilities: [], actions: [], selection_slots: { nodes: [], groups: [], single_group: [] }, connection_rules: [] } as CanvasConfigData,
    })
    for (const [nodeType, name, count] of [['text', '文本示例', 2], ['image', '图片示例', 2], ['video', '视频示例', 1]] as const) {
      const container = document.createElement('div')
      document.body.append(container)
      const root = createRoot(container)
      flushSync(() => root.render(<CanvasNodeModelControls nodeType={nodeType} selection={{ modelId: `${nodeType}-demo`, capabilityKey: nodeType === 'image' ? 'text_to_image' : '', parameterValues: {} }} onSelectionChange={vi.fn()} />))
      expect(container.querySelector('[aria-label^="选择模型，当前"]')?.getAttribute('aria-label')).toBe(`选择模型，当前${name}`)
      // 模式只看模型自身的 capabilities，与画布配置中的能力列表无关。
      expect(container.querySelectorAll('button')).toHaveLength(count)
      flushSync(() => root.unmount())
      container.remove()
    }
    const absent = document.createElement('div')
    document.body.append(absent)
    const root = createRoot(absent)
    flushSync(() => root.render(<CanvasNodeModelControls nodeType="audio" selection={{ modelId: '', capabilityKey: '', parameterValues: {} }} onSelectionChange={vi.fn()} />))
    expect(absent.querySelectorAll('button')).toHaveLength(0)
    expect(absent.textContent).toContain('暂无可用模型')
    flushSync(() => root.unmount())
    absent.remove()
    expect(getCanvasModels).not.toHaveBeenCalled()
  })

  it('图片模型根层参数可用于空节点初始化、控件渲染和模型切换', () => {
    const model: CanvasModel = {
      id: 'image-flat', name: '图片模型', description: '', node_type: 'image', require_face_audit: false,
      params: [{ key: 'aspect_ratio', name: "画面比例", options: [{ name: '1:1', value: '1:1' }, { name: '4:3', value: '4:3' }], default: '1:1' }],
      materials: { image: { min: 0, max: 14 } },
    }
    const config = {
      estimate_parameter_keys: { config: [], calculate: [], other: [] },
      version: 'v1', generated_at: '', actions: [], connection_rules: [],
      selection_slots: { nodes: [], groups: [], single_group: [] },
      capabilities: [
        { id: 'text_to_image', name: '文生图', node_type: 'image', selector: 'auto', default_model: model, model_list: [model.id], materials: {} },
        { id: 'image_edit', name: '单图编辑', node_type: 'image', selector: 'auto', default_model: model, model_list: [model.id], materials: { image: { min: 1, max: 1 } } },
      ],
      node_types: [{ id: 'image', name: '图片', description: '', icon: '', canvas_available: true, default_capability: 'text_to_image', default_model: model, model_list: [model.id], slots: { try: [], toolbar: [] } }],
    } as CanvasConfigData
    const templates = { templates: { image: { nodes: [{
      id: '', version: 0, node_type: 'task', kind: 'image', source: 'generate', name: '', group_id: null,
      position: { x: null, y: null }, size: { width: null, height: null }, status: { state: 'idle', job_id: null, error: null },
      connections: { incoming: [], outgoing: [] }, inputs: { model: { id: '', version: '' }, parameters: { aspect_ratio: null } },
      content: { selected_result_id: '', results: [] },
    }] } } } as unknown as CanvasConfigBundle['templates']
    const bundle = { config, templates, models: [model] }
    const defaults = buildTaskNodeDefaults('image', bundle)
    expect(defaults.inputs).toMatchObject({ model: { id: model.id }, parameters: { aspect_ratio: '1:1' } })
    expect(buildCanvasModelSelectionPatch('image', { modelId: model.id, capabilityKey: '', parameterValues: { aspect_ratio: '4:3' } }, bundle, defaults.inputs))
      .toMatchObject({ inputs: { model: { id: model.id }, parameters: { aspect_ratio: '4:3' } } })
    expect(buildChatGenerationOptions('image', model, '', { aspect_ratio: '1:1' }))
      .toEqual({ image: { model: model.id, params: { aspect_ratio: '1:1' } } })
    expect(buildChatGenerationOptions('image', model, 'image_edit', { aspect_ratio: '1:1' }))
      .toEqual({ image: { model: model.id, params: { aspect_ratio: '1:1' } } })

    useCanvasModelCatalogStore.setState({ status: 'ready', config,
      response: { code: 200, message: '请求成功', data: { version: 'v1', generated_at: '', models: [model] } } })
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)
    flushSync(() => root.render(<CanvasNodeModelControls nodeType="image" selection={{ modelId: model.id, capabilityKey: 'text_to_image', parameterValues: { aspect_ratio: '1:1' } }} onSelectionChange={vi.fn()} />))
    expect(container.textContent).toContain('图片模型')
    expect(container.querySelector('[aria-label^="选择能力"]')).toBeNull()
    expect(container.textContent).not.toContain('文生图')
    expect(container.querySelector('[aria-label^="生成参数"]')).not.toBeNull()
    expect(container.querySelector('[aria-label^="生成参数"]')?.getAttribute('aria-label')).toContain('画面比例1:1')
    flushSync(() => root.unmount())
    container.remove()
  })
})
