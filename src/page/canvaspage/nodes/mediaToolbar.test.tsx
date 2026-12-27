// @vitest-environment jsdom
// 验证节点与组操作条、参考胶囊数量和上传入口、连线引用卡片、音频热区、提示词弹窗及剪贴板交互。
import { act, type PointerEvent, type PropsWithChildren } from 'react'
import { AudioContent } from './taskNode/components/AudioContent'
import { GenerationOverlay } from './taskNode/components/GenerationOverlay'
import { ControlChips } from './taskNode/components/ControlChips'
import { renderToStaticMarkup } from 'react-dom/server'
import { flushSync } from 'react-dom'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SchemaNodeControls } from './SchemaNodeControls'
import { GraphActionToolbar } from './GraphActionToolbar'
import { GroupNodeActionToolbar } from './GroupNodeActionToolbar'
import { GroupActionExecutorContext } from './GroupActionExecutorContext'
import { useCanvasModelCatalogStore } from '@/stores/canvasModelCatalogStore'
import type { CanvasConfigData } from '@/api/canvasConfig'
import { NodePromptInfo } from './function/prompt-info'
import { nodeActionList, resolveGroupActions } from './action/action'
import { resolveNodeActionList } from './action/resolve'
import type { NodeActionModule, ToolbarLeafAction } from './function/types'
import type { GraphNodeAction } from '../graphDocument'
import { toast } from '@/components/toast'
import { useRFStore } from '@/stores/canvasStore'
import { selectNodeFromContent } from './nodeContentSelection'
import { collectConnectedUpstreamAssetMentionRefs, collectConnectedUpstreamReferenceItems } from './taskNode/upstreamReferences'
import { UpstreamReferenceStrip } from './taskNode/components/UpstreamReferenceStrip'
import dynamicImports from '@tabler/icons-react/dist/esm/dynamic-imports.mjs'

vi.mock('@/components/toast', () => ({ toast: vi.fn() }))
vi.mock('@xyflow/react', () => ({
  NodeToolbar: ({ children }: PropsWithChildren) => <div>{children}</div>,
  Position: { Top: 'top' },
}))
let root: Root | undefined
const originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
afterEach(() => {
  root?.unmount()
  root = undefined
  document.body.innerHTML = ''
  if (originalClipboard) Object.defineProperty(navigator, 'clipboard', originalClipboard)
  else Reflect.deleteProperty(navigator, 'clipboard')
  vi.clearAllMocks()
})

it('提交中卡片立即显示状态，发送按钮禁用并提供加载反馈', () => {
  document.body.innerHTML = renderToStaticMarkup(<>
    <GenerationOverlay visible status="submitting" />
    <ControlChips isRunning submitting onRun={() => undefined} />
  </>)
  expect(document.querySelector('[role="status"]')?.textContent).toBe('提交中')
  const button = document.querySelector('button')!
  expect(button.disabled).toBe(true)
  expect(button.querySelector('.animate-spin')).not.toBeNull()
  expect(button.getAttribute('aria-label')).toBe('提交中')
})

it('@ 候选只包含当前节点直接入线且有素材结果的媒体或 Entity', () => {
  const nodes = [...['image', 'video', 'unrelated', 'empty'].map(id => ({
    id, position: { x: 0, y: 0 }, data: {
      label: ` 节点-${id}.png `,
      kind: id === 'video' ? 'video' : 'image',
      content: { selected_result_id: id === 'empty' ? null : id, results: id === 'empty' ? [] : [{
        id, media_type: id === 'video' ? 'video' : 'image', asset_id: id, name: `${id}.png`, http_url: `https://example.test/${id}`,
        thumbnail_url: id === 'video' ? 'https://example.test/video-cover' : undefined,
      }] },
    },
  })), {
    id: 'entity', position: { x: 0, y: 0 }, data: {
      label: '主体节点名称', kind: 'entity', content: { selected_result_id: null, results: [{ id: 'main-result', media_type: 'image' as const, type: 'main' as const, asset_id: 'main-asset', http_url: 'https://example.test/entity' }] },
    },
  }]
  nodes.push(...['text', 'audio'].map(id => ({
    id, position: { x: 0, y: 0 }, data: { label: id, kind: id, inputs: { prompt: id === 'text' ? '上游正文' : '' }, content: { selected_result_id: null, results: [] } },
  })))
  const edges = [
    { id: 'image-in', source: 'image', target: 'target' },
    { id: 'video-in', source: 'video', target: 'target' },
    { id: 'empty-in', source: 'empty', target: 'target' },
    { id: 'entity-in', source: 'entity', target: 'target' },
    { id: 'text-in', source: 'text', target: 'target' },
    { id: 'audio-in', source: 'audio', target: 'target' },
    { id: 'other-in', source: 'unrelated', target: 'other' },
    { id: 'out', source: 'target', target: 'unrelated' },
  ]
  expect(collectConnectedUpstreamAssetMentionRefs(nodes, edges, 'target').map(item => item.nodeId)).toEqual(['image', 'video', 'entity'])
  expect(collectConnectedUpstreamAssetMentionRefs(nodes, edges, 'target').map(item => item.displayName))
    .toEqual([' 节点-image.png ', ' 节点-video.png ', '主体节点名称'])
  expect(collectConnectedUpstreamAssetMentionRefs(nodes, edges, 'target')[0]).toMatchObject({
    rawLabel: ' 节点-image.png ', assetName: 'image.png', username: 'image',
  })
  expect(collectConnectedUpstreamAssetMentionRefs(nodes, edges, 'target').find(item => item.nodeId === 'entity')).toMatchObject({
    username: 'entity', assetId: 'main-asset', assetUrl: 'https://example.test/entity',
    thumbnailUrl: undefined,
  })
  expect(collectConnectedUpstreamReferenceItems(nodes, edges, 'target').find(item => item.sourceNodeId === 'entity')).toMatchObject({
    label: '主体节点名称', thumbnailUrl: undefined, previewUrl: 'https://example.test/entity',
  })
  expect(collectConnectedUpstreamReferenceItems(nodes, edges, 'target').find(item => item.sourceNodeId === 'image')).toMatchObject({
    previewUrl: 'https://example.test/image',
  })
  expect(collectConnectedUpstreamReferenceItems(nodes, edges, 'target').find(item => item.sourceNodeId === 'video')).toMatchObject({
    thumbnailUrl: 'https://example.test/video-cover', previewUrl: 'https://example.test/video',
  })
  expect(collectConnectedUpstreamReferenceItems(nodes, edges, 'target').find(item => item.sourceNodeId === 'text')).toMatchObject({
    sourceKind: 'text', label: 'text', textContent: '上游正文', thumbnailUrl: null, previewUrl: null,
  })
  expect(collectConnectedUpstreamReferenceItems(nodes, edges, 'target').find(item => item.sourceNodeId === 'audio')).toMatchObject({
    thumbnailUrl: null, previewUrl: null,
  })
  expect(collectConnectedUpstreamAssetMentionRefs(nodes, edges.filter(edge => edge.id !== 'image-in'), 'target').map(item => item.nodeId)).toEqual(['video', 'entity'])
})

it.each(['image', 'video', 'entity'])('%s 的入线卡片与正文候选使用一致的缩略图地址', kind => {
  const source = { id: 'source', position: { x: 0, y: 0 }, data: {
    kind, label: '素材', content: { selected_result_id: 'result', results: [{ id: 'result', media_type: kind === 'entity' ? 'image' : kind, type: kind === 'entity' ? 'main' : undefined, asset_id: 'asset', name: '素材', http_url: 'https://example.test/entity', thumbnail_url: ' https://example.test/thumbnail \n' }] },
  } }
  const edges = [{ id: 'edge', source: source.id, target: 'target' }]
  const [card] = collectConnectedUpstreamReferenceItems([source], edges, 'target')
  const [mention] = collectConnectedUpstreamAssetMentionRefs([source], edges, 'target')
  expect(card.thumbnailUrl).toBe(kind === 'entity' ? ' https://example.test/thumbnail \n' : 'https://example.test/thumbnail')
  expect(mention.thumbnailUrl).toBe(card.thumbnailUrl)
  expect(source.data.content.results[0].thumbnail_url).toBe(' https://example.test/thumbnail \n')
})

it('上游文本卡只预览当前选中的生成正文，不借用旧结果或提示词', () => {
  const source = { id: 'text', position: { x: 0, y: 0 }, data: {
    kind: 'text', label: '分镜文案', inputs: { prompt: '旧提示词' },
    content: { selected_result_id: 'current', results: [
      { id: 'previous', media_type: 'text', text: '旧正文' },
      { id: 'current', media_type: 'text', text: '当前正文' },
    ] },
  } }
  const edges = [{ id: 'text-in', source: 'text', target: 'video' }]
  expect(collectConnectedUpstreamReferenceItems([source], edges, 'video')[0].textContent).toBe('当前正文')
  source.data.content.selected_result_id = 'missing'
  expect(collectConnectedUpstreamReferenceItems([source], edges, 'video')[0].textContent).toBe('')
})

it('连线引用仅 Entity 展示名称，普通节点保持方卡', () => {
  const items = [
    { edgeId: 'entity-edge', sourceNodeId: 'entity', sourceKind: 'entity', label: '主体名称', thumbnailUrl: 'https://example.test/entity.png', previewUrl: null },
    { edgeId: 'text-edge', sourceNodeId: 'text', sourceKind: 'text', label: '文案名称', thumbnailUrl: null, previewUrl: null, textContent: '正文内容' },
    { edgeId: 'audio-edge', sourceNodeId: 'audio', sourceKind: 'audio', label: '音频名称', thumbnailUrl: null, previewUrl: null },
    { edgeId: 'video-edge', sourceNodeId: 'video', sourceKind: 'video', label: '视频名称', thumbnailUrl: 'https://example.test/video.png', previewUrl: null },
    { edgeId: 'image-edge', sourceNodeId: 'image', sourceKind: 'image', label: '图片名称', thumbnailUrl: 'https://example.test/image.png', previewUrl: null },
  ]
  const html = renderToStaticMarkup(<UpstreamReferenceStrip targetNodeId="target" items={items}
    onRemove={vi.fn()} onUpload={vi.fn()} uploadDisabled={false} />)
  const container = document.createElement('div')
  container.innerHTML = html
  const cards = container.querySelectorAll('.tc-task-node__upstream-reference-card')
  expect(cards).toHaveLength(5)
  expect(Array.from(cards, card => card.querySelector('.tc-task-node__upstream-reference-ordinal')?.textContent)).toEqual(['1', '2', '3', '4', '5'])
  expect(Array.from(cards).every(card => card.getAttribute('draggable') === 'false' && card.classList.contains('nodrag') && card.classList.contains('nopan'))).toBe(true)
  expect(cards[0].querySelector('img')?.getAttribute('draggable')).toBe('false')
  expect(cards[0].textContent).toContain('主体名称')
  expect(cards[0].textContent).toContain('Entity')
  expect(cards[1].classList.contains('w-9.5')).toBe(true)
  expect(cards[2].classList.contains('w-9.5')).toBe(true)
  expect(cards[1].textContent).not.toContain('文案名称')
  expect(cards[1].getAttribute('aria-label')).toBe('引用节点：文案名称')
  expect(cards[3].querySelector('.tc-task-node__upstream-reference-play[aria-hidden="true"].pointer-events-none')).not.toBeNull()
  expect(cards[4].querySelector('.tc-task-node__upstream-reference-play')).toBeNull()
})

it('参考胶囊分类计数，空态隐藏方形入口，两个上传入口共用回调与禁用状态', () => {
  const container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  const onUpload = vi.fn()
  const onCanvasClick = vi.fn()
  // 在同一组件上增删引用，验证数量和空态随现有展示列表更新。
  const renderReferences = (kinds: string[], disabled = false, canAddEntity = true) => {
    const items = kinds.map((sourceKind, index) => ({ edgeId: `edge-${index}`, sourceNodeId: `node-${index}`,
      sourceKind, label: `素材-${index}`, thumbnailUrl: null, previewUrl: null }))
    flushSync(() => root!.render(<div onClick={onCanvasClick}><UpstreamReferenceStrip targetNodeId="target" items={items}
      canAddEntity={canAddEntity} disabled={disabled} uploadDisabled={disabled} onRemove={vi.fn()} onUpload={onUpload} /></div>))
  }
  for (const kinds of [[], ['image'], ['entity'], ['image', 'video', 'entity'], []]) {
    renderReferences(kinds)
    const reference = container.querySelector<HTMLButtonElement>('[aria-label^="上传参考素材"]')!
    const entity = container.querySelector<HTMLButtonElement>('[aria-label^="添加 Entity"]')!
    const entityCount = kinds.filter(kind => kind === 'entity').length
    const referenceCount = kinds.length - entityCount
    expect(reference.textContent?.trim()).toBe(`参考${referenceCount ? ` ${referenceCount}` : ''}`)
    expect(entity.textContent?.trim()).toBe(`Entity${entityCount ? ` ${entityCount}` : ''}`)
    expect(container.querySelectorAll('.tc-task-node__upstream-reference-card')).toHaveLength(kinds.length)
    expect(Array.from(container.querySelectorAll('.tc-task-node__upstream-reference-ordinal'), badge => badge.textContent)).toEqual(kinds.map((_, index) => String(index + 1)))
    expect(container.querySelectorAll('.tc-task-node__upstream-reference-add')).toHaveLength(kinds.length ? 1 : 0)
    expect(container.querySelector('.tc-task-node__upstream-reference-strip')!.children).toHaveLength(kinds.length ? 2 : 1)
  }
  renderReferences(['entity'])
  flushSync(() => container.querySelector<HTMLButtonElement>('[aria-label^="上传参考素材"]')!.click())
  flushSync(() => container.querySelector<HTMLButtonElement>('.tc-task-node__upstream-reference-add')!.click())
  expect(onUpload).toHaveBeenCalledTimes(2)
  expect(onCanvasClick).not.toHaveBeenCalled()
  renderReferences(['entity'], true)
  const disabledButtons = container.querySelectorAll<HTMLButtonElement>('[aria-label^="上传参考素材"], [aria-label^="添加 Entity"], .tc-task-node__upstream-reference-add')
  expect(disabledButtons).toHaveLength(3)
  for (const button of disabledButtons) {
    expect(button.disabled).toBe(true)
    flushSync(() => button.click())
  }
  expect(onUpload).toHaveBeenCalledTimes(2)
  renderReferences([], false, false)
  expect(container.querySelector('[aria-label^="添加 Entity"]')).toBeNull()
})

// 测试辅助渲染器接收已按接口顺序解析的按钮。
function render(actions: ToolbarLeafAction<NodeActionModule>[], options: { activeActionId?: string; viewOnly?: boolean; prompt?: string; onExecute?: ReturnType<typeof vi.fn> } = {}) {
  const container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  flushSync(() => root!.render(<SchemaNodeControls
    actions={actions} editor={[]} inputs={{ prompt: options.prompt }}
    visible viewOnly={options.viewOnly || false}
    activeActionId={options.activeActionId}
    onExecute={options.onExecute || vi.fn()} onFieldChange={vi.fn()}
  />))
  return container
}

// 自定义展示用例沿用真实模块，未注册的测试 ID 只提供空执行模块。
const action = (id: string, label = id, extra: Partial<ToolbarLeafAction<NodeActionModule>> = {}): ToolbarLeafAction<NodeActionModule> => ({
  id, label, type: 'action', handlerFile: nodeActionList.find(item => item.id === id)?.handlerFile || { execute: vi.fn() }, ...extra,
})
// 构造后端按钮对象；省略 icon 时清除前端配置的图标。
const serverAction = (id: string, label = id, icon?: GraphNodeAction['icon'], dividerBefore = false): GraphNodeAction => ({ id, label, ...(icon ? { icon } : {}), dividerBefore })
describe('节点 schema 顶部按钮', () => {
  it('图标加载前保留按钮文字，完成后保留同一个按钮及键盘焦点', async () => {
    const module = await dynamicImports['file-cv']()
    let finish!: (value: typeof module) => void
    const loader = vi.spyOn(dynamicImports, 'file-cv').mockImplementation(() => new Promise(resolve => { finish = resolve }))
    const environment = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    const previousActEnvironment = environment.IS_REACT_ACT_ENVIRONMENT
    environment.IS_REACT_ACT_ENVIRONMENT = true
    try {
      let container!: HTMLDivElement
      await act(async () => { container = render([action('preview', '预览', { icon: 'file-cv', display: 'icon' })]) })
      const button = container.querySelector('button')!
      expect(button.textContent).toBe('预览')
      await act(async () => button.focus())
      await act(async () => finish(module))
      expect(container.querySelector('button')).toBe(button)
      expect(document.activeElement).toBe(button)
      expect(button.querySelector('.tabler-icon-file-cv')).not.toBeNull()
      expect(button.getAttribute('aria-label')).toBe('预览')
    } finally {
      loader.mockRestore()
      environment.IS_REACT_ACT_ENVIRONMENT = previousActEnvironment
    }
  })

  it.each(['writing', 'notes', 'copy', 'scooter', 'star-filled'])('顶部按钮支持旧白名单外的 Tabler 名称 %s', async icon => {
    const container = render([action('preview', '预览', { icon, display: 'icon' })])
    await vi.waitFor(() => expect(container.querySelector(`[aria-label="预览"] .tabler-icon-${icon}`)).not.toBeNull())
  })

  it('未知图标的纯图标动作保留可见文字和点击行为', () => {
    const onExecute = vi.fn()
    const container = render([action('preview', '预览', { icon: 'unknown-icon', display: 'icon' })], { onExecute })
    const button = container.querySelector('button')!
    expect(button.textContent).toBe('预览')
    expect(button.querySelector('svg')).toBeNull()
    button.click()
    expect(onExecute).toHaveBeenCalledTimes(1)
  })

  it('节点按钮按后端顺序和展示字段显示', () => {
    const resolved = resolveNodeActionList([
      serverAction('preview', '后端预览', 'arrows-diagonal', true),
      serverAction('add_to_chat', '加入会话', 'message-circle-plus', true),
    ])
    const container = render(resolved)
    expect(Array.from(container.querySelectorAll('button')).map(button => button.getAttribute('aria-label') || button.textContent)).toEqual(['后端预览', '加入会话'])
    expect(container.querySelectorAll('.top-toolbar-divider')).toHaveLength(1)
  })

  it('未注册节点按钮只警告一次且不影响相邻按钮', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      const items = resolveNodeActionList([serverAction('unknown'), serverAction('download')])
      expect(items.map(item => item.id)).toEqual(['download'])
      expect(resolveNodeActionList([serverAction('unknown')])).toEqual([])
      expect(warn).toHaveBeenCalledTimes(1)
      expect(warn).toHaveBeenCalledWith('未注册的节点按钮：unknown')
    } finally {
      warn.mockRestore()
    }
  })

  it('后端省略 icon 和返回 false 时覆盖前端图标与分隔线', () => {
    const resolved = resolveNodeActionList([serverAction('preview', '服务端预览')])
    expect(resolved[0]).toMatchObject({ label: '服务端预览', dividerBefore: false })
    expect(resolved[0]).not.toHaveProperty('icon')
    expect(resolved[0]).not.toHaveProperty('display')
    const container = render(resolved)
    expect(container.querySelector('button')?.textContent).toBe('服务端预览')
    expect(container.querySelector('button svg')).toBeNull()
  })

  it('接口动作为空时不显示节点按钮', () => {
    const container = render(resolveNodeActionList([]))
    expect(container.querySelectorAll('button')).toHaveLength(0)
    expect(container.querySelector('.canvas-node-bottom-panel')).toBeNull()
  })

  it('只渲染编辑区时无需传入空动作和空执行函数', () => {
    const container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
    flushSync(() => root!.render(<SchemaNodeControls
      editor={[{ field: 'inputs.title', label: '标题', control: 'text' }]}
      inputs={{ title: '组标题' }} visible viewOnly={false} onFieldChange={vi.fn()}
    />))
    expect(container.querySelector('.canvas-node-top-toolbar')).toBeNull()
    expect(container.querySelector('input')?.value).toBe('组标题')
  })

  it('按 schema 顺序和竖线渲染，图标由 icon 字段决定', async () => {
    const container = render([
      action('download', '下载', { icon: 'pencil', dividerBefore: true }),
      action('add_to_chat', '加入会话', { icon: 'message-circle-plus' }),
      action('preview', '预览', { icon: 'arrows-diagonal', display: 'icon', dividerBefore: true }),
    ])
    await vi.waitFor(() => expect(Array.from(container.querySelectorAll('button')).map(button => button.textContent)).toEqual(['下载', '加入会话', '']))
    expect(container.querySelectorAll('.top-toolbar-divider')).toHaveLength(1)
    await vi.waitFor(() => expect(container.querySelector('.tabler-icon-pencil')).not.toBeNull())
    expect(container.querySelector('[aria-label="预览"] .tabler-icon-arrows-diagonal')).not.toBeNull()
  })

  it('首个有效按钮前不显示竖线', () => {
    const container = render(resolveNodeActionList([
      serverAction('download', '下载', 'download', true),
      serverAction('add_to_chat', '加入会话', 'message-circle-plus', true),
    ]))
    expect(Array.from(container.querySelectorAll('button')).map(button => button.getAttribute('aria-label') || button.textContent)).toEqual(['下载', '加入会话'])
    expect(container.querySelectorAll('.top-toolbar-divider')).toHaveLength(1)
  })

  it('未下发图标时仍显示文字并可执行动作', () => {
    const onExecute = vi.fn()
    const container = render(resolveNodeActionList([serverAction('reverse', '反推提示词')]), { onExecute })
    const button = container.querySelector('button')!
    expect(button.textContent).toBe('反推提示词')
    expect(button.querySelector('svg')).toBeNull()
    flushSync(() => button.click())
    expect(onExecute).toHaveBeenCalledTimes(1)
  })

  it('激活态文案取自 schema', () => {
    const onExecute = vi.fn()
    const container = render([action('edit_text', '编辑文本', { activeLabel: '完成' })], { activeActionId: 'edit_text', onExecute })
    expect(container.querySelector('button')?.textContent).toBe('完成')
    flushSync(() => container.querySelector('button')!.click())
    expect(onExecute).toHaveBeenCalledTimes(1)
  })

  it('提示词按钮只在 schema 指定时出现，只读可查看', async () => {
    const container = render([action('prompt_info', '提示详情', { icon: 'info-circle', display: 'icon' })], { prompt: '第一行\n第二行 <内容>', viewOnly: true })
    const button = container.querySelector<HTMLButtonElement>('button')!
    expect(button.getAttribute('aria-label')).toBe('提示详情')
    expect(button.disabled).toBe(false)
    flushSync(() => button.click())
    await vi.waitFor(() => expect(document.querySelector('[data-slot="popover-content"]')?.textContent).toContain('第二行 <内容>'))
  })

  it('提示词按钮未声明纯图标样式时显示 schema 文案', () => {
    const container = render([action('prompt_info', '查看提示词', { icon: 'info-circle' })])
    expect(container.querySelector('button')?.textContent).toBe('查看提示词')
  })

  it('提示词按钮未下发 icon 时不使用组件默认图标', () => {
    const container = render(resolveNodeActionList([serverAction('prompt_info', '查看提示词')]))
    expect(container.querySelector('button')?.textContent).toBe('查看提示词')
    expect(container.querySelector('button svg')).toBeNull()
  })

  it.each([undefined, '', '  \n '])('缺少有效 prompt（%s）时提示且不打开弹窗', prompt => {
    const container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
    flushSync(() => root!.render(<NodePromptInfo prompt={prompt} />))
    flushSync(() => container.querySelector('button')!.click())
    expect(toast).toHaveBeenCalledWith('没有 prompt', 'info')
    expect(document.querySelector('[data-slot="popover-content"]')).toBeNull()
  })

  it('查看提示词可关闭，复制保留原始空白且弹窗事件不传给画布', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    const onCanvasClick = vi.fn()
    const onCanvasPointerDown = vi.fn()
    const onCanvasKeyDown = vi.fn()
    document.body.addEventListener('click', onCanvasClick)
    document.body.addEventListener('pointerdown', onCanvasPointerDown)
    document.body.addEventListener('keydown', onCanvasKeyDown)
    const container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
    flushSync(() => root!.render(<NodePromptInfo prompt={'  第一行\n第二行  '} />))

    const trigger = container.querySelector<HTMLButtonElement>('button')!
    flushSync(() => trigger.click())
    await vi.waitFor(() => expect(document.querySelector('[data-slot="popover-content"]')).not.toBeNull())
    const content = document.querySelector<HTMLElement>('[data-slot="popover-content"]')!
    content.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    content.dispatchEvent(new KeyboardEvent('keydown', { key: 'x', bubbles: true }))
    const copyButton = document.querySelector<HTMLButtonElement>('[aria-label="复制提示词"]')!
    flushSync(() => copyButton.click())
    await vi.waitFor(() => expect(writeText).toHaveBeenCalledWith('  第一行\n第二行  '))
    await vi.waitFor(() => expect(toast).toHaveBeenCalledWith('提示词已复制', 'success'))
    expect(onCanvasClick).not.toHaveBeenCalled()
    expect(onCanvasPointerDown).not.toHaveBeenCalled()
    expect(onCanvasKeyDown).not.toHaveBeenCalled()

    flushSync(() => trigger.click())
    await vi.waitFor(() => expect(document.querySelector('[data-slot="popover-content"]')).toBeNull())
    document.body.removeEventListener('click', onCanvasClick)
    document.body.removeEventListener('pointerdown', onCanvasPointerDown)
    document.body.removeEventListener('keydown', onCanvasKeyDown)
  })

  it('系统剪贴板写入失败时提示错误', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('不可写'))
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    const container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
    flushSync(() => root!.render(<NodePromptInfo prompt="测试提示词" />))
    flushSync(() => container.querySelector<HTMLButtonElement>('button')!.click())
    await vi.waitFor(() => expect(document.querySelector<HTMLButtonElement>('[aria-label="复制提示词"]')).not.toBeNull())

    flushSync(() => document.querySelector<HTMLButtonElement>('[aria-label="复制提示词"]')!.click())
    await vi.waitFor(() => expect(toast).toHaveBeenCalledWith('复制提示词失败', 'error'))
  })
})

describe('共用组按钮条', () => {
  it('按选区优先展示可用配置，仅在当前槽位没有可用动作时恢复默认按钮', async () => {
    const container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
    const executor = { selectedGroupId: 'g', runningGroupId: null, execute: vi.fn() }
    const previous = useCanvasModelCatalogStore.getState().config
    const config: CanvasConfigData = {
      version: 'test', generated_at: '', estimate_parameter_keys: { calculate: [], config: [], other: [] },
      node_types: [], connection_rules: [], capabilities: [],
      actions: [
        { id: 'group_selection', icon: 'clock' },
        { id: 'ungroup_node', icon: 'scissors' },
        { id: 'add_group_to_chat', icon: 'message_circle_plus' },
      ].map(item => ({ ...item, label: item.id, scope: 'group', placement: 'action', type: 'action' } as const)),
      selection_slots: {
        nodes: [{ action: 'group_selection', label: '建组' }, { action: 'add_group_to_chat', label: '批量引用' }],
        groups: [{ action: 'ungroup_node', label: '拆组' }, { action: 'add_group_to_chat', label: '引用多组' }, { action: 'add_group_to_chat', label: '重复' }],
        single_group: [{ action: 'ungroup_node', label: '拆组' }],
      },
    }
    // 在同一挂载点切换选区，验证不会沿用旧图标或其他槽位的动作。
    const show = (props: React.ComponentProps<typeof GroupNodeActionToolbar>) => flushSync(() => root!.render(
      <GroupActionExecutorContext.Provider value={executor}><GroupNodeActionToolbar {...props} /></GroupActionExecutorContext.Provider>,
    ))
    try {
      useCanvasModelCatalogStore.setState({ config })
      show({ mode: 'selection', slot: 'nodes', canGroup: true })
      expect(container.textContent).toBe('建组批量引用')
      await vi.waitFor(() => expect(container.querySelector('.tabler-icon-clock')).not.toBeNull())
      expect(container.querySelectorAll('svg')).toHaveLength(1)
      container.querySelector('button')!.click()
      expect(executor.execute).toHaveBeenCalledWith(expect.objectContaining({ id: 'group_selection' }))
      show({ mode: 'selection', slot: 'nodes', canGroup: false })
      expect(container.textContent).toBe('批量引用')
      expect(container.querySelector('svg')).toBeNull()
      show({ mode: 'selection', slot: 'groups', canGroup: false })
      expect(container.textContent).toBe('引用多组')
      flushSync(() => useCanvasModelCatalogStore.setState({ config: { ...config, selection_slots: { ...config.selection_slots, groups: [] } } }))
      expect(container.textContent).toBe('添加到会话框')
      container.querySelector('button')!.click()
      expect(executor.execute).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'add_group_to_chat' }))
      show({ mode: 'group', nodeId: 'g', selected: true, dragging: false, zoom: 1 })
      expect(container.textContent).toBe('拆组')
      await vi.waitFor(() => expect(container.querySelector('.tabler-icon-scissors')).not.toBeNull())
      flushSync(() => useCanvasModelCatalogStore.setState({ config: { ...config, actions: config.actions.map(({ icon, ...item }) => item) } }))
      expect(container.querySelector('svg')).toBeNull()
      expect(container.textContent).toBe('拆组')
      flushSync(() => useCanvasModelCatalogStore.setState({ config: null }))
      expect(container.textContent).toBe('添加到会话框解组')
      container.querySelectorAll('button')[1].click()
      expect(executor.execute).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'ungroup_node' }))
      show({ mode: 'group', nodeId: 'g', selected: true, dragging: true, zoom: 1 })
      expect(container.childElementCount).toBe(0)
      show({ mode: 'selection', slot: 'nodes', canGroup: true })
      expect(container.textContent).toBe('添加到会话框打组')
      container.querySelectorAll('button')[1].click()
      expect(executor.execute).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'group_selection' }))
      show({ mode: 'selection', slot: 'nodes', canGroup: false })
      expect(container.textContent).toBe('添加到会话框')
      // 仅配置了不适用于本次选区的打组动作，或误用了节点级会话动作。
      flushSync(() => useCanvasModelCatalogStore.setState({ config: {
        ...config,
        actions: [...config.actions, { id: 'add_to_chat', scope: 'node', type: 'action', placement: 'action', label: '节点引用' }],
        selection_slots: { nodes: [config.selection_slots.nodes[0]], groups: [], single_group: [{ action: 'add_to_chat', label: '节点引用' }] },
      } }))
      expect(container.textContent).toBe('添加到会话框')
      show({ mode: 'group', nodeId: 'g', selected: true, dragging: false, zoom: 1 })
      expect(container.textContent).toBe('添加到会话框解组')
      flushSync(() => useCanvasModelCatalogStore.setState({ config }))
      expect(container.textContent).toBe('拆组')
    } finally {
      flushSync(() => useCanvasModelCatalogStore.setState({ config: previous }))
    }
  })

  it('菜单触发器不追加固定图标', () => {
    const markup = renderToStaticMarkup(<GraphActionToolbar<NodeActionModule> actions={[{ id: 'menu', type: 'menu', label: '菜单', items: [] }]} onAction={() => {}} />)
    expect(markup).not.toContain('<svg')
  })

  it('共用容器只展示接口授权的组按钮', () => {
    const container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
    const onAction = vi.fn()
    flushSync(() => root!.render(<GraphActionToolbar actions={[action('preview', '预览')]} onAction={onAction} />))
    expect(container.querySelector('.canvas-node-top-toolbar')).not.toBeNull()

    flushSync(() => root!.render(<GraphActionToolbar actions={resolveGroupActions([
      serverAction('run_selected_group', '整组执行'), serverAction('create_group_template', '创建模板'), serverAction('create_group_workflow', '创建工作流'),
    ])} onAction={onAction} />))
    const buttons = Array.from(container.querySelectorAll('button'))
    expect(buttons.map(button => button.textContent)).toEqual(['整组执行', '创建模板', '创建工作流'])
    expect(buttons.every(button => button.querySelector('svg') === null)).toBe(true)
    expect(buttons.every(button => button.className.includes('h-7'))).toBe(true)
    flushSync(() => buttons[0].click())
    expect(onAction).toHaveBeenCalledWith(expect.objectContaining({ id: 'run_selected_group' }))
    flushSync(() => buttons[1].click())
    expect(onAction).toHaveBeenCalledWith(expect.objectContaining({ id: 'create_group_template' }))
    flushSync(() => buttons[2].click())
    expect(onAction).toHaveBeenCalledWith(expect.objectContaining({ id: 'create_group_workflow' }))
  })
})

it('音频在用户播放前不预取元数据，接口缺少名称时省略标题', () => {
  const card = document.createElement('div')
  card.innerHTML = renderToStaticMarkup(<AudioContent url="https://example.test/original.wav" onRequestSelect={() => {}} />)
  const player = card.querySelector('audio')!
  expect(player.preload).toBe('none')
  expect(player.getAttribute('src')).toBe('https://example.test/original.wav')
  expect(card.querySelector('.audio-node-title')).toBeNull()
  expect(card.querySelector('.tc-task-node__audio')?.classList.contains('nodrag')).toBe(false)
  expect(card.querySelector('.audio-node-play-control')?.classList.contains('nodrag')).toBe(true)
  expect(card.querySelector('img.audio-node-waveform')?.getAttribute('src')).toBe(`${import.meta.env.BASE_URL}canvas-audio-wave.svg`)
  expect(card.querySelector('[data-slot="slider"]')).toBeNull()
  expect(card.querySelector('.audio-node-volume')).toBeNull()
})

it('不可拖动内容区按主键选中，并用组合键切换当前节点', () => {
  const state = useRFStore.getState()
  const onNodesChange = vi.fn()
  const spy = vi.spyOn(useRFStore, 'getState').mockReturnValue({
    ...state,
    nodes: [
      { id: 'first', selected: true, data: {}, position: { x: 0, y: 0 } },
      { id: 'second', selected: true, data: {}, position: { x: 1, y: 0 } },
    ],
    onNodesChange,
  } as typeof state)
  try {
    selectNodeFromContent('second', false, { button: 0, metaKey: false, ctrlKey: false, shiftKey: false } as PointerEvent<HTMLElement>)
    expect(onNodesChange).toHaveBeenCalledWith([{ id: 'first', type: 'select', selected: false }])
    onNodesChange.mockClear()
    selectNodeFromContent('second', false, { button: 0, metaKey: false, ctrlKey: true, shiftKey: false } as PointerEvent<HTMLElement>)
    expect(onNodesChange).toHaveBeenCalledWith([{ id: 'second', type: 'select', selected: false }])
  } finally {
    spy.mockRestore()
  }
})
