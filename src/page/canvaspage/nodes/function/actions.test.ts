import { submitCanvasJob } from '../../runner/canvasGeneration'
vi.mock('../../runner/canvasGeneration', () => ({ submitCanvasJob: vi.fn(async () => undefined) }))
import { useUIStore } from '@/stores/uiStore'
import { toast } from '@/components/toast'
import { downloadUrl } from '@/lib/download'
import { beforeEach,describe,expect,it,vi } from 'vitest'
import { useRFStore } from '@/stores/canvasStore'
import { dispatchNodeAction } from './dispatch'
import { executeNodeApiAction } from './api'
import { groupGridLayoutAction } from './layout-grid'
import { ungroupAction } from './ungroup'
import { actionConfig, nodeActionList, resolveGroupActions } from '../action/action'
import { resolveNodeMedia } from './media'
import { createNodeActionContext } from './context'
import type { NodeActionContext, NodeActionModule, ToolbarLeafAction } from './types'
import type { GroupSelectionActionModule, GroupSelectionRuntimeContext } from './types'
import type { GraphNodeAction } from '../../graphDocument'

vi.mock('@/components/toast', () => ({ toast: vi.fn(), toastController: { show: vi.fn(), update: vi.fn() } }))
vi.mock('@/stores/uiStore', () => ({ useUIStore: { getState: vi.fn() } }))
vi.mock('@/stores/canvasStore', () => ({ useRFStore: { getState: vi.fn() } }))
vi.mock('@/lib/download', async importOriginal => ({
  ...await importOriginal<typeof import('@/lib/download')>(), downloadUrl: vi.fn(),
}))
vi.mock('./api', () => ({ executeNodeApiAction: vi.fn() }))

// 从普通节点运行态配置读取真实绑定；未知 ID 用空模块验证拒绝执行。
const action = (id: string): ToolbarLeafAction<NodeActionModule> => ({
  id, label: id, type: 'action', handlerFile: nodeActionList.find(item => item.id === id)?.handlerFile ?? {},
})
// 从节点工具栏的真实动作中读取绑定，避免重新建立执行注册表。
const findNodeHandler = (id: string): NodeActionModule | undefined => nodeActionList.find(item => item.id === id)?.handlerFile
// 构造接口动作，测试组解析时的 ID 匹配、展示字段和数组顺序。
const serverActions = (ids: readonly string[]): GraphNodeAction[] => ids.map(id => ({ id, label: id, dividerBefore: false }))
// 从接口控制的组动作列表读取处理文件。
const findGroupHandler = (id: string): GroupSelectionActionModule => resolveGroupActions(serverActions([id]))[0].handlerFile
// 为节点按钮执行构造不含 API 分流字段的上下文。
const context = (): NodeActionContext => ({ nodeId: 'node-test', viewOnly: false, getMedia: () => null })

describe('节点按钮注册与执行', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(submitCanvasJob).mockReset()
    vi.mocked(submitCanvasJob).mockResolvedValue(undefined)
    vi.mocked(executeNodeApiAction).mockReset()
    vi.mocked(executeNodeApiAction).mockResolvedValue(undefined)
  })

  it.each(['run_node', 'run_image_edit'])('%s 从处理文件调用节点 API', async id => {
    await dispatchNodeAction(context(), action(id))
    expect(executeNodeApiAction).toHaveBeenCalledWith('node-test', id)
  })

  it('前端按钮配置 ID 唯一且每个按钮直接绑定对应模块', () => {
    const allButtonIds = actionConfig.action.map(item => item.id)
    expect(new Set(allButtonIds).size).toBe(allButtonIds.length)
    expect(actionConfig.action.every(item => !('behavior' in item) && !('executor' in item) && !('actionId' in item))).toBe(true)
    expect(actionConfig.action.every(item => item.scope === 'node' || item.scope === 'group')).toBe(true)
    expect(new Set(nodeActionList.map(item => item.id)).size).toBe(nodeActionList.length)
    expect(nodeActionList.every(item => 'handlerFile' in item)).toBe(true)
    for (const item of actionConfig.action.filter(item => item.scope === 'node')) {
      expect(item.handlerFile).toBe(findNodeHandler(item.id))
    }
    for (const item of actionConfig.action.filter(item => item.scope === 'group')) {
      expect(item.handlerFile).toBe(findGroupHandler(item.id))
    }
  })

  it('本地注册表只绑定执行模块，展示位置由接口槽位决定', () => {
    expect(actionConfig.action.every(item => Object.keys(item).sort().join() === 'handlerFile,id,scope')).toBe(true)
    expect(findNodeHandler('text_generate')).toBeDefined()
  })

  it('文本生成 Try 只打开已有操作区', async () => {
    const openGenerationPanel = vi.fn()
    await dispatchNodeAction({ ...context(), commands: { openGenerationPanel } }, action('text_generate'))
    expect(openGenerationPanel).toHaveBeenCalledOnce()
    expect(executeNodeApiAction).not.toHaveBeenCalled()
  })

  it('自己编写内容直接打开编辑器，不触发顶部编辑切换或生成请求', async () => {
    const openTextEditor = vi.fn()
    const editText = vi.fn()
    await dispatchNodeAction({ ...context(), commands: { openTextEditor, editText } }, action('write_content'))
    expect(openTextEditor).toHaveBeenCalledOnce()
    expect(editText).not.toHaveBeenCalled()
    expect(executeNodeApiAction).not.toHaveBeenCalled()
  })

  it('组节点按接口顺序和展示字段解析自身按钮', () => {
    const groupEntries = actionConfig.action.filter(item => item.scope === 'group')
    expect(resolveGroupActions(serverActions(groupEntries.map(item => item.id)).reverse()).map(item => item.id)).toEqual(groupEntries.map(item => item.id).reverse())
    expect(resolveGroupActions([])).toEqual([])
    expect(resolveGroupActions([{ id: 'run_selected_group', label: '后端组执行', icon: 'route', dividerBefore: true }])[0]).toMatchObject({ label: '后端组执行', icon: 'route', dividerBefore: true })
    expect(resolveGroupActions(serverActions(['run_selected_group']))[0]).not.toHaveProperty('activeLabel')
    expect(resolveGroupActions([{ ...serverActions(['run_selected_group'])[0], activeLabel: '后端运行文案' }])[0].activeLabel).toBe('后端运行文案')
    expect(findGroupHandler('run_selected_group')).toBeDefined()
  })

  it('跳过未注册组按钮和旧 ID，保留其他接口动作并只警告一次', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      const items = serverActions(['group-selection', 'group_selection', 'unknown', 'ungroup-node', 'ungroup_node'])
      expect(resolveGroupActions(items).map(item => item.id)).toEqual(['group_selection', 'ungroup_node'])
      expect(resolveGroupActions(serverActions(['unknown']))).toEqual([])
      expect(warn).toHaveBeenCalledTimes(3)
      expect(warn).toHaveBeenCalledWith('未注册的组按钮：unknown')
      expect(findGroupHandler('ungroup_node')).toBe(ungroupAction)
    } finally {
      warn.mockRestore()
    }
  })

  it('接口打组入口调用选区建组，固定排序仍使用处理模块', () => {
    const addGroupForSelection = vi.fn()
    const arrangeGroupChildren = vi.fn()
    vi.mocked(useRFStore.getState).mockReturnValue({ addGroupForSelection, arrangeGroupChildren } as unknown as ReturnType<typeof useRFStore.getState>)
    void findGroupHandler('group_selection').execute({} as GroupSelectionRuntimeContext)
    expect(addGroupForSelection).toHaveBeenCalledTimes(1)
    void groupGridLayoutAction.execute({ layoutScope: { groupId: 'group-1' } } as GroupSelectionRuntimeContext)
    expect(arrangeGroupChildren).toHaveBeenCalledWith('group-1', 'grid')
  })

  it('解组使用当前唯一选中组的执行上下文', () => {
    const ungroupGroupNode = vi.fn()
    vi.mocked(useRFStore.getState).mockReturnValue({ ungroupGroupNode } as unknown as ReturnType<typeof useRFStore.getState>)
    vi.mocked(useUIStore.getState).mockReturnValue({ viewOnly: false } as ReturnType<typeof useUIStore.getState>)
    void ungroupAction.execute({ selectedGroupIds: ['group-1'] } as unknown as GroupSelectionRuntimeContext)
    expect(ungroupGroupNode).toHaveBeenCalledWith('group-1')
    void ungroupAction.execute({ selectedGroupIds: ['group-1', 'group-2'] } as unknown as GroupSelectionRuntimeContext)
    expect(ungroupGroupNode).toHaveBeenCalledTimes(1)
    vi.mocked(useUIStore.getState).mockReturnValue({ viewOnly: true } as ReturnType<typeof useUIStore.getState>)
    void ungroupAction.execute({ selectedGroupIds: ['group-2'] } as unknown as GroupSelectionRuntimeContext)
    expect(ungroupGroupNode).toHaveBeenCalledTimes(1)
  })

  it.each([['video_edit', 'video_edit'], ['video_extend', 'video_extension']])('%s 创建目标模式的下游，并遵循只读限制', async (actionId, capability) => {
    const createVideoDownstream = vi.fn()
    vi.mocked(useRFStore.getState).mockReturnValue({ createVideoDownstream } as unknown as ReturnType<typeof useRFStore.getState>)
    const ctx = context()
    await dispatchNodeAction({ ...ctx, viewOnly: true }, action(actionId))
    expect(toast).toHaveBeenCalledTimes(1)
    expect(toast).toHaveBeenCalledWith('只读模式不可操作', 'warning')
    expect(createVideoDownstream).not.toHaveBeenCalled()
    vi.mocked(toast).mockClear()
    await dispatchNodeAction(ctx, action(actionId))
    expect(createVideoDownstream).toHaveBeenCalledTimes(1)
    expect(createVideoDownstream).toHaveBeenCalledWith('node-test', capability)
    expect(toast).not.toHaveBeenCalled()
    expect(executeNodeApiAction).not.toHaveBeenCalled()
  })

  it('未知按钮没有处理文件时拒绝执行，且不会触发 API', async () => {
    const ctx = context()
    expect(findNodeHandler('toString')).toBeUndefined()
    expect(findNodeHandler('outpaint')).toBeUndefined()
    expect(findNodeHandler('ocr')).toBeUndefined()
    await dispatchNodeAction(ctx, action('unknown'))
    expect(executeNodeApiAction).not.toHaveBeenCalled()
    expect(toast).toHaveBeenCalledWith('未注册的节点动作：unknown', 'warning')
  })

  it('按钮模块只持有点击逻辑，已合并的按钮不保留旧 ID', () => {
    for (const item of actionConfig.action.filter(item => item.scope === 'node')) {
      expect('isVisible' in item.handlerFile).toBe(false)
      expect('executor' in item).toBe(false)
    }
    expect(findNodeHandler('preview')).toBeDefined()
    expect(findNodeHandler('open-asset')).toBeUndefined()
    expect(findNodeHandler('open')).toBeUndefined()
    expect(findNodeHandler('download')).toBeDefined()
    expect(findNodeHandler('download-asset')).toBeUndefined()
    expect(findNodeHandler('duplicate-node')).toBeUndefined()
    expect(findNodeHandler('duplicate')).toBeUndefined()
    expect(findNodeHandler('delete')).toBeUndefined()
    expect(findNodeHandler('delete-node')).toBeUndefined()
    expect(findNodeHandler('copy')).toBeUndefined()
    expect(findNodeHandler('open_history')).toBeDefined()
    expect(findNodeHandler('video-history')).toBeUndefined()
    expect(findNodeHandler('rename')).toBeUndefined()
    expect(findNodeHandler('prompt_info')?.Toolbar).toBeDefined()
  })

  it('当前 schema 动作可执行会话占位与文本编辑', async () => {
    const editText = vi.fn()
    await dispatchNodeAction({ ...context(), commands: { editText } }, action('edit_text'))
    expect(editText).toHaveBeenCalledTimes(1)
    await dispatchNodeAction(context(), action('add_to_chat'))
    expect(toast).toHaveBeenCalledWith('添加到会话框逻辑待确认', 'info')
  })

  it('图层拆分占位动作仅提示，不执行接口', async () => {
    const ctx = context()
    await dispatchNodeAction(ctx, action('layer_split'))
    expect(toast).toHaveBeenCalledWith('图层拆分逻辑待确认', 'info')
    expect(executeNodeApiAction).not.toHaveBeenCalled()
  })

  it.each(['text', 'image', 'video', 'audio'])('重新生成 %s 只创建副本，不发送或提示未接入', async kind => {
    const nodes: Array<{ id: string; data: { kind: string } }> = []
    const regenerateNode = vi.fn(() => { nodes.push({ id: 'copy-id', data: { kind } }); return 'copy-id' })
    vi.mocked(useRFStore.getState).mockReturnValue({ regenerateNode, nodes } as unknown as ReturnType<typeof useRFStore.getState>)
    const ctx = context()
    await dispatchNodeAction(ctx, action('regenerate'))
    expect(regenerateNode).toHaveBeenCalledWith('node-test')
    expect(executeNodeApiAction).not.toHaveBeenCalled()
    expect(nodes).toEqual([{ id: 'copy-id', data: { kind } }])
    expect(submitCanvasJob).not.toHaveBeenCalled()
    expect(toast).not.toHaveBeenCalled()
  })

  it('复制后用户手动运行副本，使用本次编辑的提示词且只提交一次', async () => {
    const nodes = [{ id: 'copy-id', data: { kind: 'text' } }]
    const regenerateNode = vi.fn(() => 'copy-id')
    vi.mocked(useRFStore.getState).mockReturnValue({ regenerateNode, nodes } as unknown as ReturnType<typeof useRFStore.getState>)
    await dispatchNodeAction(context(), action('regenerate'))
    expect(submitCanvasJob).not.toHaveBeenCalled()
    await dispatchNodeAction({ ...context(), nodeId: 'copy-id', run: {
      prompt: '用户修改后的提示词', isPlainTextNode: true, hasImage: false,
      buildFeaturePatch: vi.fn(), setPrompt: vi.fn(), runSelected: vi.fn(),
    } }, action('run'))
    expect(submitCanvasJob).toHaveBeenCalledTimes(1)
    expect(submitCanvasJob).toHaveBeenCalledWith('text', 'copy-id', '用户修改后的提示词')
  })

  it('复制失败只提示错误，不进入发送链路', async () => {
    const nodes = [{ id: 'copy-id', data: { kind: 'image' } }]
    const regenerateNode = vi.fn(() => 'copy-id')
    vi.mocked(useRFStore.getState).mockReturnValue({ regenerateNode, nodes } as unknown as ReturnType<typeof useRFStore.getState>)
    regenerateNode.mockImplementationOnce(() => { throw new Error('复制失败') })
    await dispatchNodeAction(context(), action('regenerate'))
    expect(submitCanvasJob).not.toHaveBeenCalled()
    expect(nodes).toHaveLength(1)
    expect(toast).toHaveBeenCalledWith('复制失败', 'error')
  })

  it('图片编辑直接打开 PoseEditor 命令', async () => {
    const imageEdit = vi.fn()
    await dispatchNodeAction({ ...context(), commands: { imageEdit } }, action('image_edit'))
    expect(imageEdit).toHaveBeenCalledTimes(1)
    expect(executeNodeApiAction).not.toHaveBeenCalled()
  })

  it('只读模式不会调用接口', async () => {
    const ctx = context()
    await dispatchNodeAction({ ...ctx, viewOnly: true }, action('run_node'))
    expect(executeNodeApiAction).not.toHaveBeenCalled()
  })

  it('API 动作等待期间阻止重复执行，完成后释放', async () => {
    let finish!: () => void
    const ctx = context()
    vi.mocked(executeNodeApiAction).mockImplementation(() => new Promise<void>(resolve => { finish = resolve }))
    const target = action('run_node')
    const first = dispatchNodeAction(ctx, target)
    await dispatchNodeAction(ctx, target)
    expect(executeNodeApiAction).toHaveBeenCalledTimes(1)
    expect(executeNodeApiAction).toHaveBeenCalledWith('node-test', 'run_node')
    finish()
    await first
    const next = dispatchNodeAction(ctx, target)
    expect(executeNodeApiAction).toHaveBeenCalledTimes(2)
    finish()
    await next
  })

  it('失败后可以重试，未确认的本地操作仅提示，不调用接口', async () => {
    const ctx = context()
    vi.mocked(executeNodeApiAction).mockRejectedValue(new Error('服务不可用'))
    await dispatchNodeAction(ctx, action('run_node'))
    await dispatchNodeAction(ctx, action('run_node'))
    expect(executeNodeApiAction).toHaveBeenCalledTimes(2)
    expect(toast).toHaveBeenCalledWith('服务不可用', 'error')
    vi.mocked(executeNodeApiAction).mockClear()
    await dispatchNodeAction(ctx, action('upscale'))
    expect(executeNodeApiAction).not.toHaveBeenCalled()
    expect(toast).toHaveBeenCalledWith('高清处理逻辑待确认', 'info')
  })

  it.each(['image', 'video', 'audio'] as const)('预览支持当前 %s 结果', async kind => {
    const openPreview = vi.fn()
    vi.mocked(useUIStore.getState).mockReturnValue({ openPreview } as unknown as ReturnType<typeof useUIStore.getState>)
    const ctx = context()
    ctx.getMedia = vi.fn(() => ({ kind, url: 'https://example.test/media', name: '示例' }))
    await dispatchNodeAction(ctx, action('preview'))
    expect(ctx.getMedia).toHaveBeenCalledWith()
    expect(openPreview).toHaveBeenCalledWith({ kind, url: 'https://example.test/media', name: '示例' })
  })

  it('预览、下载及剪辑只读取当前结果的名称和详情，不传递节点标题', () => {
    const data = { label: '已重命名节点', kind: 'image', content: { selected_result_id: 'second', results: [
      { id: 'first', media_type: 'image', url: 'gs://first', http_url: 'https://example.test/first', name: 'first.png' },
      { id: 'second', media_type: 'image', url: 'gs://second', http_url: 'https://example.test/second', name: 'original.png' },
    ] } }
    expect(resolveNodeMedia(data)).toEqual({
      url: 'https://example.test/second', kind: 'image', name: 'original.png',
      details: data.content.results[1],
    })
    expect(resolveNodeMedia({ label: '上传图片', imageResults: [{ url: 'gs://upload', name: 'upload.jpg' }] })).toBeNull()
    expect(resolveNodeMedia({ textResults: [{ text: '文本' }] })).toBeNull()
  })

  it.each([
    ['原素材', 'png', '原素材.png'],
    ['照片.JPG', 'png', '照片.JPG'],
    ['', 'png', '地址文件.webp'],
    [null, 'png', '地址文件.webp'],
    ['照片', null, '地址文件.webp'],
  ])('下载使用素材名 %s 和选中结果格式 %s，缺少时取原链接', async (name, file_format, filename) => {
    const ctx = context()
    const url = 'https://example.test/地址文件.webp?signature=abc#hash'
    // 节点标题和首条结果都有完整文件名，即使当前素材名缺失也不能借用。
    ctx.getMedia = () => resolveNodeMedia({ label: '已重命名节点.jpg', kind: 'image', content: { selected_result_id: 'r', results: [
      { id: 'other', media_type: 'image', name: '其他图片.jpg', file_format: 'jpg', http_url: 'https://example.test/other.jpg' },
      { id: 'r', media_type: 'image', http_url: url, name, file_format },
    ] } })
    await dispatchNodeAction(ctx, action('download'))
    expect(downloadUrl).toHaveBeenCalledWith(expect.objectContaining({ url, filename }))
  })

  it('视频历史预览使用点开素材的名称、地址和格式，不借用主视频', async () => {
    const openPreview = vi.fn()
    const video = { id: 'history', media_type: 'video', http_url: 'https://example.test/history', name: '旧素材', file_format: 'mp4' }
    const data = { label: '新片名', kind: 'video', content: { selected_result_id: 'primary', results: [
      { id: 'primary', media_type: 'video', http_url: 'https://example.test/main', file_format: 'mov' }, video,
    ] } }
    vi.mocked(useUIStore.getState).mockReturnValue({ openPreview, viewOnly: false } as unknown as ReturnType<typeof useUIStore.getState>)
    vi.mocked(useRFStore.getState).mockReturnValue({ nodes: [{ id: 'n', data }] } as unknown as ReturnType<typeof useRFStore.getState>)
    const ctx = createNodeActionContext('n', { getMedia: () => ({ url: video.http_url, kind: 'video', name: video.name }) })
    await dispatchNodeAction(ctx, action('preview'))
    expect(openPreview).toHaveBeenCalledWith({ kind: 'video', url: video.http_url, name: video.name, details: video })
    await dispatchNodeAction(ctx, action('download'))
    expect(downloadUrl).toHaveBeenCalledWith({ url: video.http_url, filename: '旧素材.mp4' })
  })

  it('历史视频没有唯一格式时保留原链接，明确传空预览时不选主结果', () => {
    const url = 'https://example.test/history.mp4'
    const data = { label: '片段', kind: 'video', content: { selected_result_id: 'r', results: [
      { id: 'r', media_type: 'video', http_url: url, file_format: 'mov' },
      { id: 'history', media_type: 'video', http_url: url, file_format: 'mp4' },
    ] } }
    expect(resolveNodeMedia(data, { kind: 'video', url })).toEqual({ kind: 'video', url, details: undefined })
    expect(resolveNodeMedia(data, null)).toBeNull()
  })

  it('无法取得完整名称时阻止下载，不读取旧字段', async () => {
    const ctx = context()
    // 节点标题、查询参数和已退役的 fileName 均不能作为下载文件名。
    ctx.getMedia = () => resolveNodeMedia({ label: '标题.jpg', kind: 'image', content: { selected_result_id: 'r', results: [{ id: 'r', media_type: 'image', http_url: 'https://example.test/original?file=x.png', fileName: 'old.png' }] } })
    await dispatchNodeAction(ctx, action('download'))
    expect(downloadUrl).not.toHaveBeenCalled()
    expect(toast).toHaveBeenCalledWith('素材文件名或格式异常，无法下载', 'warning')
  })

  it('顶部执行直接提交 Job 和当前提示词', async () => {
    const data = { kind: 'image', prompt: '原提示词', inputs: { prompt: '原提示词' } }
    const state = { nodes: [{ id: 'node-test', data }], updateNodeData: vi.fn() }
    vi.mocked(useRFStore.getState).mockReturnValue(state as unknown as ReturnType<typeof useRFStore.getState>)
    const ctx = context()
    ctx.run = {
      prompt: ' 新提示词 ', isPlainTextNode: false, hasImage: true,
      buildFeaturePatch: prompt => ({ prompt, inputs: { prompt } }),
      setPrompt: vi.fn(), runSelected: vi.fn(),
    }
    await dispatchNodeAction(ctx, action('run'))
    expect(toast).not.toHaveBeenCalledWith('自定义参数为必填项', 'warning')
    expect(submitCanvasJob).toHaveBeenCalledWith('image', 'node-test', ' 新提示词 ')
    expect(ctx.run.runSelected).not.toHaveBeenCalled()
  })

  it('节点取消动作已移除，不再触发本地停止', async () => {
    await dispatchNodeAction(context(), action('cancel'))
    expect(findNodeHandler('cancel')).toBeUndefined()
    expect(toast).toHaveBeenCalledWith('未注册的节点动作：cancel', 'warning')
  })

  it('锚点切换先确认，再恢复推导层级，并拒绝不支持的节点', async () => {
    const data: Record<string, unknown> = { kind: 'image' }
    const state = { nodes: [{ id: 'node-test', type: 'taskNode', data }], updateNodeData: vi.fn((_id, patch) => Object.assign(data, patch)), appendLog: vi.fn() }
    vi.mocked(useRFStore.getState).mockReturnValue(state as unknown as ReturnType<typeof useRFStore.getState>)
    await dispatchNodeAction(context(), action('toggle_anchor'))
    expect(data.productionLayer).toBe('anchors')
    expect(data.approvalStatus).toBe('approved')
    await dispatchNodeAction(context(), action('toggle_anchor'))
    expect(data.productionLayer).not.toBe('anchors')
    state.updateNodeData.mockClear()
    data.kind = 'video'
    await dispatchNodeAction(context(), action('toggle_anchor'))
    expect(state.updateNodeData).not.toHaveBeenCalled()
    expect(toast).toHaveBeenCalledWith('当前节点不支持锚点', 'error')
  })
})
