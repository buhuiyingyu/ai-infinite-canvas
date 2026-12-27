// @vitest-environment jsdom
// 验证节点操作区的素材标签、Skill 候选、审核状态和重复引用回读。
import { act } from 'react'
import type { Editor } from '@tiptap/core'
import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
import { useRFStore } from '@/stores/canvasStore'
import { useUIStore } from '@/stores/uiStore'
import { useCanvasModelCatalogStore } from '@/stores/canvasModelCatalogStore'
import { canvasMaterialAuditKey, useCanvasMaterialAuditStore } from '@/stores/canvasMaterialAuditStore'
import { listSkillCategories, listSkills, type SkillItem } from '@/api/skills'
import { NodePromptReferenceEditor } from './taskNode/components/NodePromptReferenceEditor'
import { writeNodePromptMediaInputs } from './function/nodePromptReferences'

vi.mock('@/api/skills', async importOriginal => ({
  ...await importOriginal<typeof import('@/api/skills')>(), listSkillCategories: vi.fn(), listSkills: vi.fn(),
}))

let root: Root | undefined
afterEach(() => {
  root?.unmount()
  root = undefined
  document.body.innerHTML = ''
  vi.clearAllMocks()
})

it('节点提示词回读把 @ID 显示成带缩略图、名称和关闭按钮的标签', async () => {
  const container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  const material = { nodeId: 'entity-node', kind: 'entity', username: 'entity-node',
    displayName: '运动主体', rawLabel: '运动主体', source: 'asset', thumbnailUrl: 'https://example.test/thumb.png',
    assetUrl: 'https://example.test/main.png', assetId: 'main-asset' } as const
  // 连接变化时保留同一编辑器，检查已保存的 @ID 在标签与普通文本间切换。
  const renderPrompt = (options: Array<Omit<typeof material, 'nodeId' | 'username'> & { nodeId: string; username: string }>) => root!.render(<NodePromptReferenceEditor prompt="请参考 @entity-node 生成"
    onChange={vi.fn()} mentionOptions={options}
    readOnly={false} placeholder="输入提示词" promptSuggestions={[]} activeSuggestion={0}
    setActiveSuggestion={vi.fn()} suggestionsAllowed={false} setSuggestionsEnabled={vi.fn()}
    onAcceptSuggestion={vi.fn()} />)
  renderPrompt([material])
  await vi.waitFor(() => expect(container.querySelector('[data-reference-name="运动主体"]')).not.toBeNull())
  expect(container.querySelector('.chat-reference-token__thumbnail img')).not.toBeNull()
  expect(container.querySelector('[aria-label="移除引用 运动主体"]')).not.toBeNull()
  renderPrompt([material, { ...material, nodeId: 'second-node', username: 'second-id' }])
  await vi.waitFor(() => expect(container.querySelector('[data-reference-name="运动主体1"]')).not.toBeNull())
  renderPrompt([])
  await vi.waitFor(() => expect(container.querySelector('[data-reference-name]')).toBeNull())
  expect(container.querySelector('[role="textbox"]')?.textContent).toContain('@entity-node')
  renderPrompt([material])
  await vi.waitFor(() => expect(container.querySelector('[data-reference-name="运动主体"]')).not.toBeNull())
})

it('节点正文引用同步当前来源与目标节点的审核状态，状态更新不回写正文', async () => {
  const previousNodes = useRFStore.getState().nodes
  const previousCatalog = useCanvasModelCatalogStore.getState()
  const previousAudit = useCanvasMaterialAuditStore.getState()
  const ui = useUIStore.getState()
  const key = canvasMaterialAuditKey(ui.currentProject?.id, ui.currentFlow.id, 'audit-target')
  const container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  const onChange = vi.fn()
  const options = (['image', 'entity'] as const).map(kind => ({ nodeId: kind, username: kind, kind,
    displayName: kind, rawLabel: kind, source: 'asset' as const, thumbnailUrl: 'https://example.test/thumb.png', assetUrl: 'https://example.test/main.png' }))
  try {
    useCanvasModelCatalogStore.setState({ response: { code: 200, message: '', data: { version: '', generated_at: '', models: [
      { id: 'audit', name: '审核模型', description: '', node_type: 'image', require_face_audit: true },
    ] } } })
    useRFStore.setState({ nodes: [
      { id: 'audit-target', position: { x: 0, y: 0 }, data: { kind: 'image', inputs: { model: { id: 'audit' } } } },
      { id: 'image', position: { x: 0, y: 0 }, data: { kind: 'image', content: { selected_result_id: 'result', results: [{ id: 'result', media_type: 'image', http_url: 'https://example.test/image', isAssetRegistered: true }] } } },
      { id: 'entity', position: { x: 0, y: 0 }, data: { kind: 'entity', content: { results: [{ id: 'main-result', media_type: 'image' as const, type: 'main' as const, url: 'gs://main', http_url: 'https://example.test/main' }, { id: 'triple-result', media_type: 'image' as const, type: 'triple' as const, url: 'gs://side', http_url: 'https://example.test/side' }] } } },
    ] })
    flushSync(() => root!.render(<NodePromptReferenceEditor targetNodeId="audit-target" prompt="@image @entity" onChange={onChange} mentionOptions={options}
      readOnly={false} placeholder="提示词" promptSuggestions={[]} activeSuggestion={0} setActiveSuggestion={vi.fn()}
      suggestionsAllowed={false} setSuggestionsEnabled={vi.fn()} onAcceptSuggestion={vi.fn()} />))
    await vi.waitFor(() => expect(container.querySelectorAll('[aria-label="人脸审核通过"]')).toHaveLength(1))
    const initialCalls = onChange.mock.calls.length
    for (const status of ['PROCESSING', 'SUCCESS', 'FAILED'] as const) {
      flushSync(() => useCanvasMaterialAuditStore.setState({ [key]: { projectId: 'test', flowId: 'test', controller: null,
        byUrl: { 'gs://main': { status: 'SUCCESS' }, 'gs://side': { status, error: status === 'FAILED' ? '测试失败' : undefined } } } }))
      const label = status === 'PROCESSING' ? '人脸审核中' : status === 'SUCCESS' ? '人脸审核通过' : '人脸审核失败：测试失败'
      await vi.waitFor(() => expect(container.querySelector('[data-reference-name="entity"]')?.querySelector(`[aria-label="${label}"]`)).not.toBeNull())
      expect(onChange.mock.calls.length).toBe(initialCalls)
    }
    // 更换来源结果不能继承旧图的通过状态；其他目标节点的审核缓存不能串入当前正文。
    flushSync(() => {
      useRFStore.setState({ nodes: useRFStore.getState().nodes.map(node => node.id === 'image'
        ? { ...node, data: { ...node.data, content: { selected_result_id: 'new', results: [{ id: 'new', media_type: 'image', url: 'gs://new', http_url: 'https://example.test/new' }] } } } : node) })
      useCanvasMaterialAuditStore.setState({ [key]: { projectId: 'test', flowId: 'test', controller: null, byUrl: {} },
        [canvasMaterialAuditKey(ui.currentProject?.id, ui.currentFlow.id, 'other-target')]: { projectId: 'test', flowId: 'test', controller: null,
          byUrl: { 'gs://new': { status: 'SUCCESS' }, 'gs://main': { status: 'SUCCESS' }, 'gs://side': { status: 'SUCCESS' } } } })
    })
    expect(container.querySelectorAll('[aria-label^="人脸审核"]')).toHaveLength(0)
    expect(onChange.mock.calls.length).toBe(initialCalls)
  } finally {
    root?.unmount(); root = undefined
    useRFStore.setState({ nodes: previousNodes })
    useCanvasMaterialAuditStore.setState(previousAudit, true)
    useCanvasModelCatalogStore.setState(previousCatalog)
  }
})

it('节点操作区普通 Enter 发送，@ 与 / 的 Enter 只确认候选', async () => {
  const previousActEnvironment = (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  const previousScrollIntoView = Element.prototype.scrollIntoView
  const previousClientRects = Range.prototype.getClientRects
  const previousBoundingRect = Range.prototype.getBoundingClientRect
  Element.prototype.scrollIntoView = vi.fn()
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList
  Range.prototype.getBoundingClientRect = () => new DOMRect()
  const skill: SkillItem = { id: 'skill-1', key: 'poster', name: '海报', description: '', covers: [], mediaTypes: ['video'], categories: [], canvasVisible: true, disabled: false }
  vi.mocked(listSkillCategories).mockResolvedValue({ categories: [] })
  vi.mocked(listSkills).mockResolvedValue({ items: [skill], nextCursor: null, hasMore: false, total: 1 })
  const submit = vi.fn()
  const mentionApplied = vi.fn()
  const promptChanged = vi.fn()
  const skillChanged = vi.fn()
  const container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  try {
    await act(async () => root!.render(<NodePromptReferenceEditor prompt="描述" onChange={promptChanged} onSubmit={submit}
      mentionOptions={[1, 2].map(index => ({ nodeId: `image-${index}`, kind: 'image', username: `asset-${index}`, displayName: '参考图', rawLabel: '参考图', source: 'asset', thumbnailUrl: `https://example.test/thumb-${index}.png`, assetUrl: `https://example.test/image-${index}.png`, assetId: `asset-${index}` }))}
      onMentionApplied={mentionApplied} skillMode="video" onSkillChange={skillChanged}
      readOnly={false} placeholder="输入提示词" promptSuggestions={[]} activeSuggestion={0}
      setActiveSuggestion={vi.fn()} suggestionsAllowed={false} setSuggestionsEnabled={vi.fn()}
      onAcceptSuggestion={vi.fn()} />))
    const textbox = container.querySelector<HTMLElement>('[role="textbox"]')!
    const editor = (textbox as HTMLElement & { editor: Editor }).editor
    // 经真实编辑器的捕获事件验证菜单优先级，不能只调用回调模拟确认。
    const press = async (key: string, options: KeyboardEventInit = {}) => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...options })
      await act(async () => textbox.dispatchEvent(event))
      return event
    }
    expect((await press('Enter')).defaultPrevented).toBe(true)
    expect(submit).toHaveBeenCalledTimes(1)
    await press('Enter', { shiftKey: true })
    expect(editor.getHTML()).toContain('<br')
    await press('Enter', { repeat: true })
    const composing = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
    Object.defineProperty(composing, 'isComposing', { value: true })
    await act(async () => textbox.dispatchEvent(composing))
    expect(submit).toHaveBeenCalledTimes(1)

    await act(async () => { editor.commands.setContent('@'); editor.view.focus(); editor.commands.setTextSelection(2) })
    // 候选菜单通过 Portal 挂在编辑器容器外。
    await vi.waitFor(() => expect(document.querySelector('[aria-label="选择会话素材"]')).not.toBeNull())
    expect((await press('Enter')).defaultPrevented).toBe(true)
    expect(mentionApplied).toHaveBeenCalledTimes(1)
    const firstToken = editor.getJSON().content?.[0].content?.find(item => item.type === 'chatReference')
    expect(firstToken && 'attrs' in firstToken ? firstToken.attrs : undefined).toMatchObject({ name: '参考图1', displayName: '参考图1' })
    expect(container.querySelector('[data-reference-name="参考图1"]')).not.toBeNull()
    expect(container.querySelector('[data-reference-name="参考图1"] img')?.getAttribute('src')).toBe('https://example.test/thumb-1.png')
    await act(async () => { editor.commands.setContent('@'); editor.view.focus(); editor.commands.setTextSelection(2) })
    await vi.waitFor(() => expect(document.querySelectorAll('[aria-label="选择会话素材"] [role="option"]')).toHaveLength(2))
    expect(Array.from(document.querySelectorAll('[aria-label="选择会话素材"] [role="option"]')).every(item => item.textContent?.includes('参考图') && !item.textContent?.includes('参考图1'))).toBe(true)
    await press('ArrowDown')
    await press('Enter')
    const secondToken = editor.getJSON().content?.[0].content?.find(item => item.type === 'chatReference')
    expect(secondToken && 'attrs' in secondToken ? secondToken.attrs : undefined).toMatchObject({ name: '参考图2', displayName: '参考图2' })
    expect(container.querySelector('[data-reference-name="参考图2"]')).not.toBeNull()
    expect(container.querySelector('[data-reference-name="参考图2"] img')?.getAttribute('src')).toBe('https://example.test/thumb-2.png')
    expect(promptChanged).toHaveBeenLastCalledWith('@参考图2 ', expect.arrayContaining([expect.objectContaining({ sourceKey: 'image-2', name: '参考图2', start: 0, end: 5 })]), false, [])

    expect(submit).toHaveBeenCalledTimes(1)

    await act(async () => { editor.commands.setContent('/'); editor.view.focus(); editor.commands.setTextSelection(2) })
    await vi.waitFor(() => expect(document.querySelector('.skill-slash-menu [role="option"]')).not.toBeNull())
    expect((await press('Enter')).defaultPrevented).toBe(true)
    expect(promptChanged).toHaveBeenLastCalledWith('/海报', [], false, [expect.objectContaining({ key: 'poster', range: [[0, 3]] })])
    expect(skillChanged).not.toHaveBeenCalled()
    expect(submit).toHaveBeenCalledTimes(1)
  } finally {
    await act(async () => root!.unmount())
    root = undefined
    Element.prototype.scrollIntoView = previousScrollIntoView
    Range.prototype.getClientRects = previousClientRects
    Range.prototype.getBoundingClientRect = previousBoundingRect
    vi.unstubAllGlobals()
    if (previousActEnvironment === undefined) Reflect.deleteProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT')
    else Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: previousActEnvironment })
  }
})

it('节点编辑器卸载后依靠保存的绑定恢复同名素材，不按新编号串绑', async () => {
  const container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  const options = ['A', 'B', 'C'].map(nodeId => ({ nodeId, username: 'shared', kind: 'image' as const,
    displayName: '图片', rawLabel: '图片', source: 'asset' as const, thumbnailUrl: `https://example.test/${nodeId}.png` }))
  const prompt = '😀@图片2生成视频@图片2'
  const mediaInputs = [{ id: 'B', type: 'image', name: '图片2', range: [[2, 6], [10, 14]] as [number, number][] }]
  const changed = vi.fn()
  // 用新的组件实例模拟刷新回读，确保没有旧 Tiptap 标签可供恢复。
  const renderRestored = (key: string, remaining: typeof options) => root!.render(<NodePromptReferenceEditor key={key}
    prompt={prompt} mediaInputs={JSON.parse(JSON.stringify(mediaInputs))} mentionOptions={remaining} onChange={changed}
    readOnly={false} placeholder="描述" promptSuggestions={[]} activeSuggestion={0} setActiveSuggestion={vi.fn()}
    suggestionsAllowed={false} setSuggestionsEnabled={vi.fn()} onAcceptSuggestion={vi.fn()} />)
  renderRestored('before', options)
  await vi.waitFor(() => expect(container.querySelector('[data-reference-name="图片2"] img')?.getAttribute('src')).toBe('https://example.test/B.png'))
  expect(container.querySelectorAll('[data-reference-name="图片2"] img')).toHaveLength(2)
  renderRestored('after', options.slice(1))
  await vi.waitFor(() => expect(container.querySelector('[data-reference-name="图片1"] img')?.getAttribute('src')).toBe('https://example.test/B.png'))
  await vi.waitFor(() => expect(changed).toHaveBeenCalled())
  const [nextPrompt, mentions] = changed.mock.calls.at(-1)!
  expect(nextPrompt).toBe('😀@图片1生成视频@图片1')
  expect(writeNodePromptMediaInputs(nextPrompt, mentions, mediaInputs, prompt)).toEqual([
    { id: 'B', type: 'image', name: '图片1', range: [[2, 6], [10, 14]] },
  ])
})
