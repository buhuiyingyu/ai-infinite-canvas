// @vitest-environment jsdom
// 验证素材驱动的模型模式补选、参数保留、可见性与运行锁，兼顾正式请求投影。

import React from 'react'
import { createRoot } from 'react-dom/client'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, afterEach, expect, it } from 'vitest'
import type { CanvasModel } from '@/api/canvasModels'
import type { CanvasConfigData } from '@/api/canvasConfig'
import { useCanvasModelCatalogStore } from '@/stores/canvasModelCatalogStore'
import { createEmptyChatSessionRuntime, useAiChatRuntimeStore } from '@/stores/chatRuntimeStore'
import { useChatModelSelection } from './useChatModelSelection'
import { ChatComposerParameters } from './ChatComposerParameters'
import { buildChatGenerationOptions } from './chatGenerationOptions'
import { countMediaKinds, getMaterialLimitReason } from '@/lib/models/canvasModelAvailability'
(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
const model: CanvasModel = { id: 'model', name: '模型', description: '', tag: '', require_face_audit: false, node_type: 'image', capabilities: {
  generate: { name: '文生图', show_in_chat: true, materials: {}, params: [{ key: 'size', name: "size", options: [{ name: 1, value: 1 }, { name: 2, value: 2 }], default: 1 }] },
  edit: { name: '参考图', show_in_chat: true, materials: { image: { min: 1, max: 1 } }, params: [{ key: 'quality', name: "quality", options: [{ name: 'high', value: 'high' }], default: 'high' }] },
} }

it('Agent 发送空面板，图片只发送 model/params，视频能力位于 params', () => {
  expect(buildChatGenerationOptions('agent', undefined, '', {})).toEqual({})
  expect(buildChatGenerationOptions('image', model, 'generate', {})).toEqual({ image: { model: 'model', params: {} } })
  expect(buildChatGenerationOptions('video', { ...model, node_type: 'video' }, 'generate', {})).toEqual({ video: { model: 'model', params: { capability: 'generate' } } })
})

it('素材数量只按当前模式 materials 的声明范围限制', () => {
  const materials = { image: { min: 1, max: 2 }, total: { min: 1, max: 2 } }
  expect(getMaterialLimitReason(materials, { image: 0, video: 0, audio: 0, total: 0 })).toContain('至少需要 1 个')
  expect(getMaterialLimitReason(materials, { image: 1, video: 0, audio: 0, total: 1 })).toBeUndefined()
  expect(getMaterialLimitReason(materials, { image: 1, video: 1, audio: 0, total: 2 })).toContain('不接受视频')
  expect(getMaterialLimitReason(materials, { image: 3, video: 0, audio: 0, total: 3 })).toContain('最多支持 2 个')
  expect(getMaterialLimitReason({ image: { min: 0, max: null } }, { image: 8, video: 0, audio: 0, total: 8 })).toBeUndefined()
})

let root: ReturnType<typeof createRoot>
beforeEach(() => {
  useCanvasModelCatalogStore.setState({ status: 'ready', error: null, response: { code: 200, message: '请求成功', data: { version: 'test', generated_at: '', models: [model] } } })
  useAiChatRuntimeStore.setState({ runtimeBySessionId: { tab: createEmptyChatSessionRuntime() }, runningSessionIds: {}, transitioning: false })
  root = createRoot(document.createElement('div'))
})
afterEach(async () => { await React.act(async () => root.unmount()); useCanvasModelCatalogStore.getState().clear() })

// 使用真实共享 Store 驱动面板、引用和运行锁重渲染，观察一次切换产生的完整选择。
async function mountSelection(mode: 'image' | 'video' = 'image') {
  let hook!: ReturnType<typeof useChatModelSelection>
  // 使用真实选择与素材计数，验证数量变化和运行锁的订阅结果。
  function Harness() {
    const runtime = useAiChatRuntimeStore(state => state.runtimeBySessionId.tab)
    const locked = useAiChatRuntimeStore(state => Boolean(state.runningSessionIds.tab))
    hook = useChatModelSelection('tab', mode, runtime.composerSelections[mode], locked,
      countMediaKinds(runtime.manualReferences.map(item => item.kind)))
    return null
  }
  await React.act(async () => root.render(<Harness />))
  return { get hook() { return hook } }
}

// 从真实运行态读取选中组合，避免仅验证 Hook 返回的展示值。
function readSelection(mode: 'image' | 'video' = 'image') {
  return useAiChatRuntimeStore.getState().runtimeBySessionId.tab.composerSelections[mode]
}

// 模拟附件增删；正文的重复 @ 不会生成新的附件条目。
async function setReferences(kinds: Array<'image' | 'video' | 'audio' | 'text' | 'entity'>) {
  await React.act(async () => useAiChatRuntimeStore.getState().updateSessionRuntime('tab', state => ({ ...state,
    manualReferences: kinds.map((kind, index) => ({ key: String(index), kind, label: '素材', url: '' })) })))
}

it('无协议全能模式时按目录顺序匹配，同一组合保留参数', async () => {
  const video: CanvasModel = { ...model, node_type: 'video', capabilities: {
    frames: { name: '首尾帧', show_in_chat: true, materials: { image: { min: 1, max: 2 } }, params: [{ key: 'duration_seconds', name: "时长", options: [{ name: 5, value: 5 }, { name: 10, value: 10 }], default: 5 }] },
    text: { name: '文生视频', show_in_chat: true, materials: {}, params: [] },
    multi: { name: '全能参考', show_in_chat: true, materials: { image: { min: 0, max: 5 }, video: { min: 0, max: 2 }, audio: { min: 0, max: 2 }, total: { min: 1, max: 5 } }, params: [] },
  } }
  useCanvasModelCatalogStore.setState({ response: { code: 200, message: '', data: { version: '', generated_at: '', models: [video] } } })
  const current = await mountSelection('video')
  expect(readSelection('video').capabilityKey).toBe('text')
  await setReferences(['image'])
  expect(readSelection('video')).toEqual({ modelId: 'model', capabilityKey: 'frames', values: { duration_seconds: 5 } })
  await React.act(async () => current.hook.selectParameter('duration_seconds', 10))
  await setReferences(['image', 'image'])
  expect(readSelection('video').values.duration_seconds).toBe(10)
  await setReferences(['image', 'image', 'image'])
  expect(readSelection('video').capabilityKey).toBe('multi')
  await setReferences(['image'])
  expect(readSelection('video').capabilityKey).toBe('frames')
  await React.act(async () => current.hook.selectCapability('frames'))
  expect(readSelection('video').values).toEqual({ duration_seconds: 5 })
  await setReferences(['image', 'video'])
  expect(readSelection('video').capabilityKey).toBe('multi')
  await setReferences(['audio'])
  expect(readSelection('video').capabilityKey).toBe('multi')
  await setReferences(['entity', 'text'])
  expect(readSelection('video').capabilityKey).toBe('frames')
  await setReferences(['text'])
  expect(readSelection('video').capabilityKey).toBe('text')
})

it('同模型优先全能参考，手选模式、参数与目录重渲染不被覆盖，素材变化重新匹配', async () => {
  const video: CanvasModel = { ...model, node_type: 'video', capabilities: {
    text: { name: '文生视频', show_in_chat: true, materials: {} },
    frames: { name: '首尾帧', show_in_chat: true, materials: { image: { min: 1, max: 2 } }, params: [{ key: 'duration_seconds', name: "时长", default: 5, options: [{ name: 5, value: 5 }, { name: 10, value: 10 }] }] },
    multi_reference_to_video: { name: '全能参考', show_in_chat: true, materials: { image: { min: 1, max: 2 } }, params: [{ key: 'duration_seconds', name: "时长", default: 6, options: [{ name: 6, value: 6 }, { name: 10, value: 10 }] }] },
  } }
  useCanvasModelCatalogStore.setState({ response: { code: 200, message: '', data: { version: '', generated_at: '', models: [video, { ...video, id: 'second' }] } } })
  const current = await mountSelection('video')
  await setReferences(['image'])
  expect(readSelection('video')).toEqual({ modelId: 'model', capabilityKey: 'multi_reference_to_video', values: { duration_seconds: 6 } })
  await React.act(async () => current.hook.selectCapability('frames'))
  await React.act(async () => current.hook.selectParameter('duration_seconds', 10))
  await React.act(async () => useCanvasModelCatalogStore.setState(state => ({ response: { ...state.response!, data: { ...state.response!.data, models: [...state.response!.data.models] } } })))
  await setReferences(['image', 'text'])
  expect(readSelection('video')).toEqual({ modelId: 'model', capabilityKey: 'frames', values: { duration_seconds: 10 } })
  await setReferences(['image', 'image'])
  expect(readSelection('video').capabilityKey).toBe('multi_reference_to_video')
  await React.act(async () => current.hook.selectCapability('frames'))
  await React.act(async () => current.hook.selectModel('second'))
  expect(readSelection('video')).toEqual({ modelId: 'second', capabilityKey: 'frames', values: { duration_seconds: 5 } })
  await setReferences([])
  expect(readSelection('video')).toEqual({ modelId: 'model', capabilityKey: 'text', values: {} })
})

it.each(['frames', 'missing', 'disabled', 'hidden'])('手选新模型时从 %s 决定模式并原子替换参数，重复选择不重置', async currentKey => {
  const available = { name: '首尾帧', show_in_chat: true, materials: { image: { min: 1, max: 2 } } }
  const first: CanvasModel = { ...model, node_type: 'video', capabilities: { [currentKey]: { ...available, params: [] } } }
  const target: CanvasModel = { ...first, id: 'target', capabilities: {
    disabled: { name: '文生视频', show_in_chat: true, materials: {} },
    hidden: { ...available, show_in_chat: false },
    frames: { ...available, params: [
      { key: 'duration_seconds', name: '时长', options: [], default: 8 },
      { key: 'enable_audio', name: '声音', options: [], default: true, fixed: false },
      { key: 'zero', name: '零', options: [], default: 0 },
      { key: 'nullable', name: '空值', options: [], default: null },
    ] },
    multi_reference_to_video: { ...available, params: [] },
  } }
  useCanvasModelCatalogStore.setState({ response: { code: 200, message: '', data: { version: '', generated_at: '', models: [first, target] } } })
  await setReferences(['image'])
  const current = await mountSelection('video')
  await React.act(async () => current.hook.selectModel(first.id))
  await React.act(async () => current.hook.selectParameter('old_only', '旧参数'))
  const changes: unknown[] = []
  const unsubscribe = useAiChatRuntimeStore.subscribe(() => changes.push(readSelection('video')))
  try {
    await React.act(async () => current.hook.selectModel('target'))
    expect(changes).toEqual([{ modelId: 'target', capabilityKey: 'frames', values: { duration_seconds: 8, enable_audio: false, zero: 0, nullable: null } }])
    expect(buildChatGenerationOptions('video', target, readSelection('video').capabilityKey, readSelection('video').values))
      .toEqual({ video: { model: 'target', params: { capability: 'frames', duration_seconds: 8, enable_audio: false, zero: 0, nullable: null } } })
    await React.act(async () => current.hook.selectParameter('duration_seconds', 10))
    await React.act(async () => current.hook.selectModel('target'))
    expect(readSelection('video').values.duration_seconds).toBe(10)
  } finally { unsubscribe() }
})

it('当前模型失效时按 list 顺序跨模型补选，手选不适用项无效', async () => {
  const first = { ...model, id: 'first', capabilities: { edit: model.capabilities!.edit } }
  const last = { ...first, id: 'last' }
  useCanvasModelCatalogStore.setState({ response: { code: 200, message: '', data: { version: '', generated_at: '', models: [first, { ...model, capabilities: { generate: model.capabilities!.generate } }, last] } } })
  const current = await mountSelection()
  expect(readSelection().modelId).toBe('model')
  await React.act(async () => current.hook.selectModel('first'))
  expect(readSelection().modelId).toBe('model')
  await setReferences(['image'])
  expect(readSelection().modelId).toBe('first')
  await React.act(async () => current.hook.selectModel('last'))
  expect(readSelection().modelId).toBe('last')
  await setReferences(['image', 'text'])
  expect(readSelection().modelId).toBe('last')
  await setReferences([])
  expect(readSelection().modelId).toBe('model')
})

it('配置默认模型与模式必须满足素材，否则按目录补选', async () => {
  useCanvasModelCatalogStore.setState({ config: { node_types: [{ id: 'image', default_model: { id: 'model' }, default_capability: 'edit' }] } as CanvasConfigData })
  await mountSelection()
  expect(readSelection()).toEqual({ modelId: 'model', capabilityKey: 'generate', values: { size: 1 } })
})

it('无可用组合保留当前选择并阻止发送，不接受未知或隐藏模式', async () => {
  const current = await mountSelection()
  const before = readSelection()
  await setReferences(['video'])
  expect(readSelection()).toEqual(before)
  expect(current.hook.materialLimitReason).toBeTruthy()
  await React.act(async () => { current.hook.selectCapability('unknown'); current.hook.selectCapability('edit') })
  expect(readSelection()).toEqual(before)
  await setReferences([])
  expect(current.hook.materialLimitReason).toBeUndefined()
})

it('没有开放模式的模型不可选，目录未就绪不自动修改选择', async () => {
  const hidden = { ...model, id: 'hidden', capabilities: { generate: { ...model.capabilities!.generate, show_in_chat: false } } }
  useCanvasModelCatalogStore.setState({ status: 'loading', response: { code: 200, message: '', data: { version: '', generated_at: '', models: [hidden, model] } } })
  const current = await mountSelection()
  expect(readSelection().modelId).toBe('')
  expect(current.hook.materialLimitReason).toBeTruthy()
  await React.act(async () => useCanvasModelCatalogStore.setState({ status: 'ready' }))
  expect(current.hook.models.map(item => item.id)).toEqual(['hidden', 'model'])
  expect(readSelection().modelId).toBe('model')
  await React.act(async () => current.hook.selectModel('hidden'))
  expect(readSelection().modelId).toBe('model')
})

it('运行锁定时不补选，解除锁定后按最新素材匹配', async () => {
  const current = await mountSelection()
  const before = readSelection()
  await React.act(async () => useAiChatRuntimeStore.setState({ runningSessionIds: { tab: true } }))
  await setReferences(['image'])
  await React.act(async () => current.hook.selectCapability('edit'))
  expect(readSelection()).toEqual(before)
  await React.act(async () => useAiChatRuntimeStore.setState({ runningSessionIds: {} }))
  expect(readSelection().capabilityKey).toBe('edit')
})

it('没有开放模式时对话不显示配置入口，节点仍显示原能力', () => {
  const hidden = { ...model, capabilities: { generate: { ...model.capabilities!.generate, show_in_chat: false } } }
  const props = { model: hidden, capabilityKey: 'generate', parameterValues: { size: '1' }, onParameterChange: () => {} }
  expect(renderToStaticMarkup(<ChatComposerParameters {...props} />)).toBe('')
  expect(renderToStaticMarkup(<ChatComposerParameters {...props} display="node" />)).toContain('文生图')
})
it('仅投影当前参数键，控件直接保留接口原始类型', async () => {
  useAiChatRuntimeStore.getState().updateSessionRuntime('tab', state => ({ ...state, composerSelections: { ...state.composerSelections,
    image: { modelId: 'model', capabilityKey: 'generate', values: { size: 'removed' } } } }))
  const current = await mountSelection()
  expect(buildChatGenerationOptions('image', model, 'generate', { size: 'removed', extra: 'keep' })).toEqual({ image: { model: 'model', params: { size: 'removed' } } })
  await React.act(async () => current.hook.selectParameter('size', 2))
  expect(useAiChatRuntimeStore.getState().runtimeBySessionId.tab.composerSelections.image.values).toEqual({ size: 2 })
  expect(buildChatGenerationOptions('image', model, 'generate', { size: 2 })).toEqual({ image: { model: 'model', params: { size: 2 } } })
  await React.act(async () => { current.hook.selectParameter('size', 'not-an-option'); current.hook.selectParameter('extra', 'keep') })
  expect(useAiChatRuntimeStore.getState().runtimeBySessionId.tab.composerSelections.image.values).toEqual({ size: 'not-an-option', extra: 'keep' })
})

it.each(['model', 'capability'])('恢复的 %s 已失效时补选可用组合', async field => {
  useAiChatRuntimeStore.getState().updateSessionRuntime('tab', state => ({ ...state, composerSelections: { ...state.composerSelections,
    image: { modelId: field === 'model' ? 'removed' : 'model', capabilityKey: field === 'capability' ? 'removed' : 'generate', values: { size: 2 } } } }))
  await mountSelection()
  expect(readSelection()).toEqual({ modelId: 'model', capabilityKey: 'generate', values: { size: 1 } })
})

it('运行期间仍禁止切换模型和能力', async () => {
  const current = await mountSelection()
  const selection = useAiChatRuntimeStore.getState().runtimeBySessionId.tab.composerSelections.image
  await React.act(async () => useAiChatRuntimeStore.setState({ runningSessionIds: { tab: true } }))
  await React.act(async () => { current.hook.selectCapability('edit'); current.hook.selectModel('model') })
  expect(useAiChatRuntimeStore.getState().runtimeBySessionId.tab.composerSelections.image).toEqual(selection)
})

it('扁平图片模型只初始化模型和参数，发送与重试均不携带模式', async () => {
  const flat: CanvasModel = { id: 'flat', name: '图片模型', description: '', node_type: 'image', require_face_audit: false,
    params: [{ key: 'resolution', name: "分辨率", options: [{ name: '1K', value: '1K' }, { name: '2K', value: '2K' }], default: '1K' }, { key: 'aspect_ratio', name: "画面比例", options: [{ name: '1:1', value: '1:1' }], default: '1:1' }], materials: { image: { min: 0, max: 14 } } }
  useCanvasModelCatalogStore.setState({ response: { code: 200, message: '', data: { version: '', generated_at: '', models: [flat] } } })
  const current = await mountSelection()
  await React.act(async () => current.hook.selectModel('flat'))
  const selection = useAiChatRuntimeStore.getState().runtimeBySessionId.tab.composerSelections.image
  expect(selection).toEqual({ modelId: 'flat', capabilityKey: '', values: { resolution: '1K', aspect_ratio: '1:1' } })
  const options = buildChatGenerationOptions('image', flat, selection.capabilityKey, selection.values)
  expect(options).toEqual({ image: { model: 'flat', params: { resolution: '1K', aspect_ratio: '1:1' } } })
  expect(buildChatGenerationOptions('image', flat, 'stale_mode', selection.values)).toEqual(options)

})
