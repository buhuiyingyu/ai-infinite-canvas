// 在隔离页面验证画布交互；重新生成专项覆盖引用保存刷新，--regenerate-upload-reference 复现上传来源与多个生成节点的对应关系。
import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'
import { installAuthSmokeFixture } from './auth-smoke-fixture.mjs'

// 使用生产预览；所有测试接口在独立浏览器上下文中拦截。
const base = process.env.WEB_BASE || 'http://127.0.0.1:8893/design'
await mkdir('artifacts/canvas-action-bar', { recursive: true })
const project = { version: 4, id: 'toolbar-check', name: '操作条验证项目', createdAt: '2026-10-14T00:00:00Z', updatedAt: '2026-10-14T00:00:00Z' }
const archiveAudio = new URL('/archive-audio.wav', base).href
const archiveAssets = ['IMAGE', 'VIDEO', 'AUDIO'].map(fileType => ({
  assetId: `archive-${fileType}`, fileType, createdAt: '2026-11-13T00:00:00Z', updatedAt: '2026-11-13T00:00:00Z',
  isAssetRegistered: fileType === 'IMAGE',
  mediaDetail: { storageProvider: 'URL', bucketName: 'fixture', filePath: fileType, fileSize: 1024, duration: 6,
    publicUrl: fileType === 'AUDIO' ? archiveAudio : `${base}/logo.png`, thumbnailUrl: `${base}/logo.png` },
}))
// 使用现行任务节点协议构造已保存的画布，工具栏和连线规则由配置夹具提供。
const node = (id, kind, x) => ({
  id, version: 0, nodeType: 'task', kind, source: kind === 'entity' ? 'entity' : 'generate', name: `${kind}节点`, groupId: null,
  position: { x, y: 100 }, size: { width: 240, height: 180 },
  status: { state: 'idle', jobId: null, error: null },
  connections: { incoming: [], outgoing: [] }, inputs: {},
  content: { selectedResultId: null, results: [], ...(kind === 'entity' ? { entityObjects: {
    entity_id: id ? 'business-subject' : '', name: '主体烟测', entity_type: 'character',
    main_view: { http_url: base+'/logo.png?original', thumbnail_http_url: base+'/logo.png?thumbnail', view_role: 'main' }, multi_views: [],
  } } : {}) },
})
// 上传回执使用当前完整节点协议，独立于本脚本其他历史场景的节点夹具。
const uploadNode = (id, kind, name, content) => ({
  id, version: 0, node_type: 'task', kind, source: 'upload', name, group_id: null,
  position: { x: 0, y: 100 }, size: { width: 320, height: 208 }, status: {},
  connections: { incoming: [], outgoing: [] }, inputs: {}, content,
})
// 主体连到图片，图片再连到视频，同时覆盖业务 ID、空顺序与显式序号零。
const taskStateDrag = process.argv.includes('--task-state-drag')
const dragHotspots = process.argv.includes('--drag-hotspots')
const connectionDrop = process.argv.includes('--connection-drop')
const connectionTargetKind = process.argv.find(arg => arg.startsWith('--connection-target='))?.split('=')[1] || 'video'
const wheelZoom = process.argv.includes('--wheel-zoom')
const videoCache = process.argv.includes('--video-cache')
const videoRetry = process.argv.includes('--video-retry')
const videoHover = process.argv.includes('--video-hover') || videoCache || videoRetry
const videoShape = process.argv.find(arg => arg.startsWith('--video-shape='))?.split('=')[1] || 'portrait'
const videoSize = { portrait: [720, 1280], landscape: [1280, 720], square: [720, 720] }[videoShape]
const videoActions = process.argv.includes('--video-actions')
const textHover = process.argv.includes('--text-hover')
const textUpstream = process.argv.includes('--text-upstream')
const manualRegenerate = process.argv.includes('--manual-regenerate')
const regenerateKind = process.argv.find(arg => arg.startsWith('--regenerate-kind='))?.split('=')[1] || 'text'
const regenerateSubmit = process.argv.includes('--regenerate-submit')
const regenerateUploadReference = process.argv.includes('--regenerate-upload-reference')
const regenerateReferences = process.argv.includes('--regenerate-references') || regenerateUploadReference
const referenceImageBase = regenerateUploadReference ? process.env.REFERENCE_IMAGE_BASE : undefined
if (regenerateReferences) assert.ok(manualRegenerate && !regenerateSubmit, '引用专项需配合重新生成检查，不能与修改参数提交专项混用')
if (regenerateSubmit) assert.ok(manualRegenerate && ['image', 'video'].includes(regenerateKind), '副本手动提交检查仅支持 image/video')
const nodeSkillSelection = process.argv.includes('--node-skill')
const nodeSkills = ['带货短视频', '视频分镜', '不可用 Skill'].map((name, index) => ({
  id: `skill-${index}`, key: `video-skill-${index}`, name, description: '节点选择验证',
  covers: [{ id: 'skill-cover', type: 'image', url: 'gs://fixture/skill.png', http_url: base + '/logo.png',
    thumbnail_url: null, thumbnail_http_url: base + '/logo.png', width: 32, height: 32 }],
  categories: [{ id: 'video', value: '视频' }], mediaTypes: ['video'], canvasVisible: true, disabled: index === 2,
}))
const submitFailure = process.argv.includes('--submit-failure')
const queryFailure = process.argv.includes('--query-failure')
const requestFailure = queryFailure || submitFailure
const allGenerationFailure = process.argv.includes('--all-generation-failure') || requestFailure
const generationKinds = allGenerationFailure || taskStateDrag ? ['text', 'image', 'video'] : ['image', 'video']
const mediaFailure = process.argv.includes('--media-failure') || allGenerationFailure
const mediaStageSize = process.argv.includes('--media-stage-size')
const referenceCycle = process.argv.includes('--reference-cycle')
const mediaGeneration = process.argv.includes('--media-generation') || mediaFailure || taskStateDrag || mediaStageSize
const entityReference = process.argv.includes('--entity-reference')
const faceAudit = process.argv.includes('--face-audit')
const chatFaceAudit = process.argv.includes('--chat-face-audit')
const uploadImageDrag = dragHotspots && process.argv.includes('--drag-upload-image')
const subjectNode = { ...node('entity-check', 'entity', 120), position: { x: 120, y: 380 } }
const imageNode = { ...node('image-check', 'image', 420), ...(uploadImageDrag ? { source: 'upload' } : null) }
const videoNode = node('video-check', 'video', 720)
if (nodeSkillSelection) {
  // 故意带入旧字段污染，验证它们既不恢复选择，也不会随原始节点基线再次保存。
  Object.assign(videoNode, { skill: nodeSkills[1], skills: [nodeSkills[1]], requiredSkills: ['legacy'] })
  videoNode.inputs = { prompt: '', skills: [], skill: nodeSkills[1], requiredSkills: ['legacy'], media_inputs: [],
    model: { id: 'video-model', version: '' }, capability: 'text_to_video' }
}
const audioNode = node('audio-check', 'audio', 1020)
const textGraphNode = node('text-check', 'text', 120)
textGraphNode.inputs = { prompt: '', model: { id: 'gemini-flash', version: '' }, skills: [], media_inputs: [] }
imageNode.content = { selectedResultId: 'photo-result', results: [{ id: 'photo-result', mediaType: 'image', assetId: 'photo-asset', name: '图像烟测.png', httpUrl: base + '/logo.png?original', thumbnailUrl: base + '/logo.png' }] }
if (textHover) {
  textGraphNode.content = { selectedResultId: 'text-result', results: [{ id: 'text-result', mediaType: 'text', text: '第一行\n第二行' }] }
  textGraphNode.connections.outgoing = [{ id: videoNode.id, role: '', order: null }]
}
if (dragHotspots) {
  videoNode.content = { selectedResultId: 'video-result', results: [{ id: 'video-result', mediaType: 'video', thumbnailUrl: base + '/logo.png' }] }
  audioNode.content = { selectedResultId: 'audio-result', results: [{ id: 'audio-result', mediaType: 'audio', httpUrl: archiveAudio }] }
}
subjectNode.connections.outgoing = [{ id: imageNode.id, role: '', order: null }]
if (entityReference) subjectNode.connections.outgoing.push({ id: videoNode.id, role: '', order: null })
imageNode.connections = { incoming: [{ id: subjectNode.id, role: '', order: null }], outgoing: [{ id: videoNode.id, role: 'reference_image', order: 0 }] }
videoNode.connections.incoming = [{ id: imageNode.id, role: 'reference_image', order: 0 }]
if (textHover) videoNode.connections.incoming.push({ id: textGraphNode.id, role: '', order: null })
if (entityReference) videoNode.connections.incoming.push({ id: subjectNode.id, role: '', order: null })
let graph = { format: 'canvas-graph', version: 1, graphId: 'toolbar-flow', revision: 0, name: project.name, maxGroupDepth: 1,
  viewport: { x: 0, y: 0, zoom: 1 }, creationOptions: [], canvasActions: [],
  nodes: [dragHotspots ? { ...textGraphNode, content: { selectedResultId: 'text-result', results: [{ id: 'text-result', mediaType: 'text', text: '画布文本热区' }] } } : textGraphNode, imageNode, videoNode, audioNode, subjectNode] }
if (process.argv.includes('--reference-thumbnail')) {
  // 三个完整同名节点共用素材 ID，验证删除前方节点后仍按来源身份恢复。
  imageNode.name = '图片'
  const second = structuredClone(imageNode)
  second.id = 'second-image'
  second.name = '图片'
  delete second.content.results[0].thumbnailUrl
  second.position = { x: 420, y: 650 }
  second.connections = { incoming: [], outgoing: [{ id: videoNode.id, role: 'image', order: 1 }] }
  graph.nodes.push(second)
  videoNode.connections.incoming.push({ id: second.id, role: 'image', order: 1 })
  const third = structuredClone(second)
  third.id = 'third-image'
  third.position = { x: 740, y: 650 }
  third.connections.outgoing[0].order = 2
  graph.nodes.push(third)
  videoNode.connections.incoming.push({ id: third.id, role: 'image', order: 2 })
}
if (process.argv.includes('--first-empty-node')) graph.nodes = []
// 媒体专项使用两个空目标，分别验证图片和视频单任务提交及结果回读。
if (mediaGeneration) graph.nodes = generationKinds.map((kind, index) => ({ ...node(`${kind}-check`, kind, 220 + index * (mediaStageSize ? 560 : 400)),
  inputs: { prompt: '', model: { id: kind === 'text' ? 'gemini-flash' : `${kind}-model`, version: '' }, skills: [], media_inputs: [],
    parameters: kind === 'video' ? { durationSeconds: null, enableAudio: true } : { enableAudio: true, durationSeconds: 6 },
    ...(kind === 'video' ? { capability: 'text_to_video' } : {}) },
}))
// 审核专项准备图片与主体引用，主图已登记、侧图待审，以验证逐视图失败及重试。
if (chatFaceAudit) {
  // 使用当前画布协议，已登记的图片与只有主图登记的主体并列，验证展示不会触发审核。
  const media = { media_type: 'image', http_url: base + '/logo.png', thumbnail_url: base + '/logo.png', is_asset_registered: true }
  const image = { ...media, id: 'photo-result', asset_id: 'photo-asset', url: 'gs://audit/image' }
  const main = { ...media, id: 'main-result', type: 'main', function_type: 'character', url: 'gs://audit/main' }
  const side = { ...main, id: 'side-result', type: 'triple', url: 'gs://audit/side', is_asset_registered: false }
  const photo = uploadNode(imageNode.id, 'image', imageNode.name, { selected_result_id: image.id, results: [image] })
  const subject = uploadNode(subjectNode.id, 'entity', subjectNode.name, { selected_result_id: '', results: [main, side] })
  graph.nodes = [{ ...photo, position: imageNode.position }, { ...subject, source: 'entity', position: subjectNode.position }]
} else if (faceAudit) {
  imageNode.connections = { incoming: [], outgoing: [{ id: videoNode.id, role: 'image', order: 0 }] }
  imageNode.content.results[0].url = 'gs://audit/image'
  subjectNode.connections = { incoming: [], outgoing: [{ id: videoNode.id, role: 'entity', order: 1 }] }
  subjectNode.content.entityObjects.main_view.isAssetRegistered = true
  subjectNode.content.entityObjects.multi_views = [{ url: 'gs://audit/side', http_url: base + '/logo.png' }]
  videoNode.connections.incoming = [{ id: imageNode.id, role: 'image', order: 0 }, { id: subjectNode.id, role: 'entity', order: 1 }]
  videoNode.inputs = { prompt: '', model: { id: 'video-model', version: '' }, capability: 'text_to_video', skills: [], media_inputs: [] }
  graph.nodes = [imageNode, subjectNode, videoNode]
}
// 编辑与延长只准备空白下游，不发送生成任务；原视频使用单独的真实可播放结果夹具。
if (videoActions) graph.nodes = [{ ...node('video-check', 'video', 220),
  inputs: { prompt: '原视频提示词', model: { id: 'video-model', version: '' }, skills: [], media_inputs: [] },
  content: { selectedResultId: 'video-result', results: [{ id: 'video-result', mediaType: 'video', assetId: 'video-asset',
    httpUrl: new URL('/reference-hover.webm', base).href, thumbnailUrl: base + '/logo.png' }] },
}]
// 配置和会话均使用当前接口结构，避免验证时请求开发代理的真实服务。
const kinds = ['text', 'image', 'video', 'audio']
const config = { version: 'test', generated_at: '', node_types: kinds.map(kind => ({
  id: kind, canvas_available: true, name: kind, description: '', icon: '', default_model: null, default_capability: null,
  model_list: [], slots: { try: [], toolbar: [] },
})), capabilities: [], actions: [], selection_slots: { nodes: [], groups: [], single_group: [] }, connection_rules: [] }
config.node_types.push({ ...config.node_types[0], id: 'entity', name: '主体类型', icon: 'user', canvas_available: false,
  slots: { try: [], toolbar: [{ action: 'preview', label: '查看主体主图' }] } })
config.actions.push({ id: 'preview', label: '主图', type: 'action', scope: 'node', placement: 'action' })
// 文本空态用真实 Try 动作 ID 检查从入口到下方操作区的界面切换。
config.node_types.find(item => item.id === 'text').slots.try = [{ upstream: 'none', actions: ['text_generate', 'write_content'] }]
config.actions.push({ id: 'text_generate', label: '写下描述生成文本', type: 'action', scope: 'node', placement: 'try' })
config.actions.push({ id: 'write_content', label: '自己编写内容', type: 'action', scope: 'node', placement: 'try' })
// 失败专项先展示媒体 Try，以验证终态后确实被失败内容替换。
if (mediaFailure) {
  config.actions.push({ id: 'first_frame_to_video', label: '首帧生成视频', type: 'action', scope: 'node', placement: 'try' })
  for (const kind of ['image', 'video']) config.node_types.find(item => item.id === kind).slots.try = [{ upstream: 'none', actions: ['first_frame_to_video'] }]
}
// 四类任务节点均提供顶部动作，以验证空节点隐藏动作及异常素材仍算非空。
for (const kind of kinds) config.node_types.find(item => item.id === kind).slots.toolbar = [{ action: 'preview', label: '预览素材' }]
// 模拟旧服务配置仍下发退役动作，验证任务节点过滤后不会重新显示或绑定失败。
config.node_types.find(item => item.id === 'video').slots.toolbar.push({ action: 'video_prompt', label: '智能生成视频提示词' })
config.actions.push({ id: 'video_prompt', label: '智能生成视频提示词', type: 'action', scope: 'node', placement: 'action' })
config.connection_rules.push({ source: 'entity', target: 'image', allowed: true }, { source: 'image', target: 'video', allowed: true })
if (connectionDrop) config.connection_rules = [...kinds, 'entity'].map(target => ({ source: 'image', target, allowed: true }))
if (videoHover) config.connection_rules.push({ source: 'video', target: 'audio', allowed: true })
if (textHover) config.connection_rules.push({ source: 'text', target: 'video', allowed: true })
if (textUpstream) config.connection_rules.push(...[...kinds, 'entity'].map(source => ({ source, target: 'text', allowed: true })))
// 参考区专项给当前视频节点开放 Entity 入线，以便验证新弹层入口。
if (process.argv.includes('--references') || process.argv.includes('--prompt-preview') || entityReference || faceAudit) config.connection_rules.push({ source: 'entity', target: 'video', allowed: true })
const templates = Object.fromEntries([...kinds, 'entity', 'group'].map(kind => [kind, {
  nodes: [{ ...node('', kind, 0), nodeType: kind === 'group' ? 'group' : 'task' }],
}]))
if (referenceCycle || videoHover || connectionDrop) {
  // 上传、视频播放和连线专项直接读取已有 HTTP 模板样例。
  const sample = JSON.parse(await readFile(new URL('../src/page/canvaspage/fixtures/node-templates.http.json', import.meta.url), 'utf8'))
  Object.assign(templates, sample.data.templates)
  config.estimate_parameter_keys = { config: [], calculate: [], other: [] }
}
if (connectionDrop) {
  // 卡片包成员沿用模板的 node_type 和 group_id，清空边后从真实图片结果拖线。
  graph.nodes = ['image', connectionTargetKind].map((kind, index) => ({
    ...structuredClone(templates[kind].nodes[0]),
    id: index ? 'video-check' : 'image-check', name: kind + '节点',
    position: { x: index ? 740 : 120, y: 100 }, size: { width: 240, height: 180 },
    connections: { incoming: [], outgoing: [] },
    inputs: kind === 'entity' ? {} : { prompt: '', model: { id: '', version: '' }, skills: [], media_inputs: [], parameters: {} },
    content: index ? { selected_result_id: null, results: [] } : {
      selected_result_id: 'photo-result', results: [{ id: 'photo-result', media_type: 'image', asset_id: 'photo-asset',
        name: '图像烟测.png', http_url: base + '/logo.png?original', thumbnail_url: base + '/logo.png' }],
    },
  }))
}
if (videoHover) {
  // 以当前协议的两个节点检查画布播放与下游静态引用，缩放后仍应能准确跳转。
  assert.ok(videoSize, '视频形状仅支持 portrait、landscape、square')
  const [video, audio] = ['video', 'audio'].map((kind, index) => ({
    ...structuredClone(templates[kind].nodes[0]), id: kind + '-check', name: index ? '音频' : '视频',
    position: { x: 260 + index * 590, y: 110 }, connections: { incoming: [], outgoing: [] },
    inputs: { prompt: '', skills: [], media_inputs: [] }, content: { selected_result_id: null, results: [] },
  }))
  video.content = { selected_result_id: 'hover-video', results: [{ id: 'hover-video', media_type: 'video',
    asset_id: 'video-asset', name: '视频烟测.mp4', http_url: new URL('/hover-video.mp4', base).href,
    thumbnail_url: new URL('/hover-cover.svg', base).href, width: videoSize[0], height: videoSize[1] }] }
  video.connections.outgoing = [{ id: audio.id, role: '', order: null }]
  audio.connections.incoming = [{ id: video.id, role: '', order: null }]
  graph.nodes = [video, audio]
  graph.viewport.zoom = 0.75
  if (videoCache) {
    // 五十个独立节点共用一段录制样片，通过查询参数区分媒体请求，避免浏览器跨节点命中。
    graph.nodes = Array.from({ length: 50 }, (_, index) => {
      const item = structuredClone(video)
      item.id = 'video-' + index
      item.position = { x: (index % 10) * 520, y: Math.floor(index / 10) * 900 }
      item.connections.outgoing = []
      item.content.results[0].http_url += '?id=' + index
      return item
    })
  }
}
if (referenceCycle) {
  // 双图上传专项保留原图与视频之间的旧引用以检查刷新后的连线。
  graph.nodes = graph.nodes.map(({ id, kind, name, source, position, size, connections }) => ({
    id, version: 0, node_type: 'task', kind, source, name, group_id: null, position, size, connections,
    status: { state: 'idle', job_id: null, error: null }, inputs: {},
    content: kind === 'image' ? { selected_result_id: 'photo-result', results: [{
      id: 'photo-result', media_type: 'image', asset_id: 'photo-asset', name: '图像烟测.png',
      http_url: base + '/logo.png?original', thumbnail_url: base + '/logo.png',
    }] } : { selected_result_id: null, results: [] },
  }))
}
if (manualRegenerate) {
  assert.ok(kinds.includes(regenerateKind), '重新生成检查类型必须是 text/image/video/audio')
  // 每轮放置一个有结果的来源；引用专项额外提供同名上游，副本沿用真实 Store 清空结果。
  const source = node(`${regenerateKind}-check`, regenerateKind, 120)
  source.inputs = { prompt: '原来的生成提示词', skills: [], media_inputs: [], parameters: {},
    model: { id: regenerateKind === 'text' ? 'gemini-flash' : `${regenerateKind}-model`, version: '' },
    ...(regenerateKind === 'video' ? { capability: 'text_to_video' } : {}) }
  if (regenerateSubmit) source.inputs.parameters = regenerateKind === 'image'
    ? { aspectRatio: '1:1', resolution: '1K' } : { durationSeconds: 4, resolution: '720p' }
  source.content = { selectedResultId: 'source-result', results: [{ id: 'source-result', mediaType: regenerateKind,
    ...(regenerateKind === 'text' ? { text: '保留原节点正文' } : { assetId: 'source-asset', name: '保留原节点素材',
      httpUrl: regenerateKind === 'audio' ? archiveAudio : regenerateKind === 'video' ? new URL('/reference-hover.webm', base).href : base + '/logo.png',
      ...(regenerateKind !== 'audio' ? { thumbnailUrl: base + '/logo.png' } : {}) }) }] }
  graph.nodes = [source]
  if (regenerateReferences) {
    // 两个同名、同素材 ID 的来源只能按节点身份区分；第二个来源在正文中重复引用。
    const upstream = ['reference-first', 'reference-second'].map((id, index) => ({
      ...structuredClone(imageNode), id, name: '图片', position: { x: -260, y: 100 + index * 260 },
      connections: { incoming: [], outgoing: [{ id: source.id, role: 'image', order: index }] },
    }))
    // 分别覆盖缺缩略图和地址首尾空白，避免上方卡片能显示但正文标签只显示类型图标。
    delete upstream[0].content.results[0].thumbnailUrl
    upstream[1].content.results[0].thumbnailUrl = ` ${base}/logo.png?thumbnail \n`
    source.connections.incoming = upstream.map((item, order) => ({ id: item.id, role: 'image', order }))
    source.inputs.prompt = '@图片2 原来的生成提示词，再用@图片2 和@图片1'
    source.inputs.media_inputs = [2, 1].map(index => ({
      id: upstream[index - 1].id, type: 'image', name: `图片${index}`,
      range: [...source.inputs.prompt.matchAll(new RegExp(`@图片${index}`, 'g'))].map(match => [match.index, match.index + match[0].length]),
    }))
    graph.nodes.push(...upstream)
    if (!config.connection_rules.some(rule => rule.source === 'image' && rule.target === regenerateKind && rule.allowed)) {
      config.connection_rules.push({ source: 'image', target: regenerateKind, allowed: true })
    }
    if (regenerateUploadReference) {
      assert.equal(regenerateKind, 'image', '上传引用复现使用图片生成节点')
      // 按用户对应报文复现三种独立身份、完整文件名、空状态和零像素尺寸；默认图片仍由本机提供。
      const uploadId = 'image-upload-9c7ecf0f-5d44-46cc-beeb-b070c58919cd'
      const filename = 'UPSCALE_20260506124600929_A629B9E4.png'
      source.id = '781fb9d8-4382-412d-bed1-b078d3cb34ce'
      source.name = '图片222222'
      source.version = 7
      source.size = { width: null, height: null }
      source.status = { state: 'success', jobId: 'completed-job', error: null }
      source.inputs.prompt = `@${filename} 改成大象`
      source.inputs.parameters = { resolution: '1K', aspectRatio: '1:1' }
      source.inputs.model = { id: 'google-gemini-3.1-flash-image', version: '' }
      source.inputs.capability = ''
      source.inputs.media_inputs = [{ id: uploadId, name: filename, type: 'image', range: [[0, filename.length + 1]] }]
      source.connections.incoming = [{ id: uploadId, role: 'image', order: 0 }]
      const siblings = ['0519bfbd-d0b6-4f25-9fd9-66d97bc9a973', 'b5e48274-23af-49e7-93c8-871fc7c3489f'].map((id, index) => ({
        ...structuredClone(source), id, position: { x: 120, y: 500 + index * 400 },
      }))
      const upload = { ...node(uploadId, 'image', -260), source: 'upload', name: filename, version: 18,
        size: { width: 320, height: 208 }, status: {},
        connections: { incoming: [], outgoing: [source, ...siblings].map(item => ({ id: item.id, role: 'image', order: 0 })) },
        content: { selectedResultId: 'image-result-up-43407b87-b998-41d8-95ce-ecb94d37d933', results: [{
          id: 'image-result-up-43407b87-b998-41d8-95ce-ecb94d37d933', mediaType: 'image',
          assetId: '0699dfa0-9b4a-4142-9f2a-2eba85c93b7a', name: filename, isAssetRegistered: false,
          httpUrl: referenceImageBase ? `${referenceImageBase}.png` : `${base}/logo.png?original`,
          thumbnailUrl: referenceImageBase ? `${referenceImageBase}_preview.png` : `${base}/logo.png?thumbnail`,
          fileFormat: 'png', width: 0, height: 0, aspectRatio: null,
        }] } }
      graph.nodes = [source, upload, ...siblings]
    }
  }
  templates[regenerateKind].nodes[0].content.selectedResultId = ''
  config.actions.push({ id: 'regenerate', label: '重新生成', type: 'action', scope: 'node', placement: 'action' })
  config.node_types.find(item => item.id === regenerateKind).slots.toolbar.push({ action: 'regenerate', label: '重新生成' })
}
if (videoActions) {
  config.connection_rules.push({ source: 'video', target: 'video', allowed: true })
  for (const [id, label] of [['video_edit', '视频编辑'], ['video_extend', '视频延长']]) {
    config.actions.push({ id, label, type: 'action', scope: 'node', placement: 'action' })
    config.node_types.find(item => item.id === 'video').slots.toolbar.push({ action: id, label })
  }
  templates.video.nodes[0].inputs = { prompt: '', skills: [], media_inputs: [], model: { id: '', version: '' }, parameters: { resolution: '', durationSeconds: null } }
}
const flow = () => ({ id: 'toolbar-flow', name: project.name, projectId: project.id, ownerType: 'project', ownerId: project.id, createdAt: project.createdAt, updatedAt: project.updatedAt, data: graph })
// 读取夹具跟随当前 AC projectData/version 快照，保存夹具仍使用现有图写接口。
const snapshot = () => ({ flowId: 'toolbar-flow', projectData: { id: project.id, name: project.name, version: 4 },
  name: project.name, version: 0, createdAt: project.createdAt, updatedAt: project.updatedAt,
  flowList: [{ flowId: 'toolbar-flow', name: project.name, version: 0 }], sessionList: [{ sessionId: 'toolbar-session', name: '测试会话', version: 0 }],
  viewport: graph.viewport, nodeList: graph.nodes.map(data => ({ nodeId: data.id, flowId: 'toolbar-flow', name: data.name, data: { nodes: [data] } })) })
// 验证真实选择、完整对象保存与刷新，以及生成请求；明确拦截生成，避免启动真实任务。
async function verifyNodeSkillSelection(page, savedBatches, generationRequests) {
  const target = page.locator('.react-flow__node[data-id="video-check"]')
  const panel = page.locator('.canvas-node-bottom-panel')
  const prompt = page.getByRole('textbox', { name: '节点提示词' })
  const menu = page.locator('.skill-slash-menu')
  const skillToken = panel.getByRole('button', { name: '关闭当前能力' })
  await target.click()
  await expect(prompt).toBeVisible()
  await expect(skillToken).toHaveCount(0)
  await prompt.fill('正文 /')
  await expect(menu).toHaveAttribute('data-node-ui-owner', 'video-check')
  await expect(menu.getByRole('option').nth(2)).toBeDisabled()
  // locator.click 会经过 pointerdown/mousedown/click，避免直接调用 DOM click 掩盖捕获阶段的失焦。
  await menu.getByRole('option').nth(0).click()
  await expect(skillToken).toHaveText('带货短视频')
  await expect(skillToken.locator('.skill-cover img')).toBeVisible()
  assert.deepEqual(await skillToken.locator('.skill-cover').evaluate(element => {
    const style = getComputedStyle(element)
    return [style.width, style.height, style.borderRadius]
  }), ['24px', '24px', '8px'], '节点标签复用聊天的 24px 封面与圆角')
  await expect(prompt).toHaveText('正文 ')
  await expect(prompt).toBeFocused()
  await expect(menu).toHaveCount(0)

  // 保留真实 @ 引用标签，键盘替换 Skill 时只删除 / 查询范围。
  await prompt.press('End')
  await page.keyboard.insertText('@')
  await expect(page.getByRole('listbox', { name: '选择会话素材' })).toBeVisible()
  await prompt.press('Enter')
  const reference = prompt.locator('[data-reference-name]')
  await expect(reference).toHaveCount(1)
  const referenceName = await reference.getAttribute('data-reference-name')
  await page.keyboard.insertText(' /')
  await expect(menu.getByRole('option')).toHaveCount(3)
  await prompt.press('ArrowDown')
  await prompt.press('Enter')
  await expect(skillToken).toHaveText('视频分镜')
  await expect(skillToken).toHaveCount(1)
  await expect(reference).toHaveAttribute('data-reference-name', referenceName)
  await expect(prompt).toBeFocused()
  await expect(menu).toHaveCount(0)

  await page.keyboard.insertText(' /')
  await expect(menu.getByRole('option')).toHaveCount(3)
  await prompt.press('ArrowUp')
  await expect(menu.getByRole('option').nth(1)).toHaveAttribute('aria-selected', 'true')
  await prompt.press('ArrowDown')
  await prompt.press('Tab')
  await expect(skillToken).toHaveText('带货短视频')
  await expect(prompt).toBeFocused()
  await expect(reference).toHaveAttribute('data-reference-name', referenceName)
  await expect(prompt).not.toContainText('/')
  await page.screenshot({ path: 'artifacts/canvas-action-bar/node-skill-selection.png' })

  // 检查真实 nodes/save 请求，而不是仅查看页面标签或测试 Store。
  await page.evaluate(() => window.silentSaveProject())
  const saved = savedBatches.flatMap(body => body.nodeList.flatMap(card => card.data.nodes)).findLast(item => item.id === 'video-check')
  assert.deepEqual(saved.inputs.skills, [nodeSkills[0]], '保存完整 Skill 对象')
  for (const field of ['skill', 'skills', 'requiredSkills']) assert.equal(Object.hasOwn(saved, field), false)
  for (const field of ['skill', 'requiredSkills']) assert.equal(Object.hasOwn(saved.inputs, field), false)
  await page.reload()
  await target.click()
  await expect(skillToken).toHaveText('带货短视频')
  await expect(skillToken.locator('.skill-cover img')).toBeVisible()
  await expect(reference).toHaveAttribute('data-reference-name', referenceName)
  assert.equal(generationRequests.length, 0, '菜单确认没有误发生成')
  await panel.getByRole('button', { name: '生成视频', exact: true }).click()
  await expect.poll(() => generationRequests.length).toBe(1)
  const generated = generationRequests[0].body.graph.nodes[0]
  assert.deepEqual(generated.inputs.skills, [nodeSkills[0]], '生成同样发送完整对象')
  for (const field of ['skill', 'skills', 'requiredSkills']) assert.equal(Object.hasOwn(generated, field), false)
  for (const field of ['skill', 'requiredSkills']) assert.equal(Object.hasOwn(generated.inputs, field), false)
  await expect(prompt).toHaveAttribute('contenteditable', 'true')
  await prompt.click()
  await prompt.press('End')

  // 其他节点仍触发失焦收起；回到原节点后，已选 Skill 和正文保持原值。
  const draft = await prompt.textContent()
  await page.keyboard.insertText(' /')
  await expect(menu).toBeVisible()
  await page.locator('.react-flow__node[data-id="image-check"]').click()
  await expect(menu).toHaveCount(0)
  await target.click()
  await expect(skillToken).toHaveText('带货短视频')
  await expect(prompt).toHaveText(`${draft} /`)
  await skillToken.click()
  await expect(skillToken).toHaveCount(0)
  await page.evaluate(() => window.silentSaveProject())
  const cleared = savedBatches.flatMap(body => body.nodeList.flatMap(card => card.data.nodes)).findLast(item => item.id === 'video-check')
  assert.deepEqual(cleared.inputs.skills, [], '清除保存空数组')
  await page.reload()
  await target.click()
  await expect(skillToken).toHaveCount(0)
  await panel.getByRole('button', { name: '生成视频', exact: true }).click()
  await expect.poll(() => generationRequests.length).toBe(2)
  assert.deepEqual(generationRequests[1].body.graph.nodes[0].inputs.skills, [], '清除后生成不恢复旧选择')
}

// 在同一张大画布上检查按需加载、命中后的真实出帧与淘汰顺序，不读取应用内部缓存。
async function verifyVideoCache(page, savedBatches, requests) {
  const surfaces = page.locator('.video-content-media')
  await expect(surfaces).toHaveCount(50)
  await expect(page.locator('video')).toHaveCount(0)
  assert.equal(requests.length, 0)
  // 等待封面完成自然高度排版及初始化镜头收敛。
  await expect(page.locator('.video-content-media .video-content-player.h-auto')).toHaveCount(50)
  const [a, b, c, d] = [23, 24, 25, 26].map(index => page.locator(`[data-id="video-${index}"] .video-content-media`))
  // 真实鼠标进入节点并等到媒体开始播放。
  async function preview(surface) {
    await surface.hover()
    const playback = surface.locator('video')
    await expect(playback).toBeVisible()
    await expect.poll(() => playback.evaluate(media => !media.paused && media.currentTime > 0)).toBe(true)
    assert.equal(await page.locator('video').evaluateAll(items => items.filter(item => !item.paused).length), 1)
    return playback
  }
  const original = await (await preview(a)).elementHandle()
  await preview(b)
  await preview(c)
  await expect(page.locator('video')).toHaveCount(3)
  await expect(a.locator('video')).toBeHidden()
  await expect(a.locator('[aria-label="视频播放控制"]')).toHaveCount(0)
  // 从真实 mouseenter 开始计算，只有已缓存的同一原生对象再次提交视频帧才会完成。
  const before = requests.length
  const latency = await original.evaluateHandle(media => {
    const result = { ms: null, loadStarts: 0 }
    media.addEventListener('loadstart', () => { result.loadStarts++ })
    media.parentElement.addEventListener('mouseenter', () => {
      const start = performance.now()
      media.requestVideoFrameCallback(() => { result.ms = performance.now() - start })
    }, { once: true })
    return result
  })
  await preview(a)
  await expect.poll(() => latency.evaluate(result => result.ms)).not.toBeNull()
  assert.equal(await original.evaluate(media => media.isConnected && media.muted && !media.paused), true)
  // 浏览器可能补读 MP4 尾部的 Range。区分片段补读和从头加载，不把补读统计成零请求。
  const reads = requests.slice(before)
  assert.equal(await latency.evaluate(result => result.loadStarts), 0, '缓存命中不能重载媒体')
  for (const read of reads) assert.match(read.range, /^bytes=[1-9]\d*-/, '命中后不应从头重新请求完整样片')
  await preview(d)
  await expect(b.locator('video')).toHaveCount(0)
  await expect(page.locator('video')).toHaveCount(3)
  await page.mouse.move(10, 10)
  await expect.poll(() => page.locator('video').evaluateAll(items => items.every(media => media.paused && media.hidden))).toBe(true)
  assert.equal(savedBatches.length, 0)
  console.log('50 个视频节点，最多 3 个播放器，命中后没有重载。重新出帧耗时', await latency.evaluate(result => result.ms), 'ms，片段补读', reads)
}

// 首次请求保持挂起直到界面超时，第一次点击返回 404，第二次点击交回正常的 MP4 夹具。
async function verifyVideoRetry(page, video, bar) {
  const retry = bar.getByRole('button', { name: '重新加载视频' })
  await expect(retry).toBeEnabled({ timeout: 13_000 })
  await expect(retry.locator('svg')).toHaveCount(1)
  await expect(retry.locator('.animate-spin')).toHaveCount(0)
  await expect(video.locator('.video-content-playback')).toHaveCount(0)
  await bar.screenshot({ path: `artifacts/canvas-action-bar/video-retry-${videoShape}.png` })
  await page.route('**/hover-video.mp4', route => route.fulfill({ status: 404, body: '' }), { times: 1 })
  const missing = page.waitForResponse(response => response.url().endsWith('/hover-video.mp4') && response.status() === 404)
  await retry.click()
  await missing
  // 真实媒体错误应立即显示刷新，不能再等一轮 10 秒。
  await expect(retry).toBeEnabled({ timeout: 3000 })
  await expect(video.locator('.video-content-playback')).toHaveCount(0)
  await retry.click()
}

// 在独立的两节点画布检查视频加载、失败重试、播放控制和静态参考卡的交互边界。
async function verifyVideoPlayback(page, savedBatches) {
  const video = page.locator('.react-flow__node[data-id="video-check"]')
  const audio = page.locator('.react-flow__node[data-id="audio-check"]')
  // 使用实际媒体时间轴验证暂停、拖动恢复、音量与移出缓存，控件不得移动节点或触发保存。
  const surface = video.locator('.video-content-media')
  const bar = video.getByRole('group', { name: '视频播放控制' })
  // 等按钮实际显示加载图标后再送回视频，避免本地小样片响应太快而漏测等待状态。
  let releaseVideo
  const pendingVideo = new Promise(resolve => { releaseVideo = resolve })
  await page.route('**/hover-video.mp4', async route => {
    await pendingVideo
    if (videoRetry) return route.abort()
    await route.fallback()
  }, { times: 1 })
  try {
    await surface.hover()
    const loading = bar.getByRole('button', { name: '视频加载中' })
    await expect(loading).toBeDisabled()
    await expect(loading.locator('svg')).toHaveCount(1)
    await expect(loading.locator('.animate-spin')).toBeVisible()
    await bar.screenshot({ path: `artifacts/canvas-action-bar/video-loading-${videoShape}.png` })
    if (videoRetry) await verifyVideoRetry(page, video, bar)
  } finally {
    releaseVideo()
  }
  const canvasPlayback = video.locator('.video-content-playback')
  await expect(canvasPlayback).toBeVisible()
  await expect.poll(() => canvasPlayback.evaluate(media => media.readyState)).toBeGreaterThanOrEqual(2)
  await expect.poll(() => canvasPlayback.evaluate(media => media.currentTime)).toBeGreaterThan(0)
  assert.equal(await canvasPlayback.evaluate(media => media.muted && media.loop && !media.paused), true, '视频节点悬停应静音循环播放')
  const initialBox = await surface.boundingBox()
  await expect(bar.getByRole('button', { name: '暂停视频' })).toBeEnabled()
  if (videoRetry) console.log('视频 10 秒超时、首次刷新返回 404、再次刷新恢复播放通过。')
  const progress = bar.getByRole('slider', { name: '播放进度' })
  await expect(progress).toBeEnabled()
  // 原片按封面相同比例完整显示，播放控件留在画面内。
  const playbackBox = await canvasPlayback.boundingBox()
  assert.deepEqual(playbackBox, initialBox)
  const controlsBox = await bar.boundingBox()
  assert.ok(controlsBox.x > playbackBox.x && controlsBox.x + controlsBox.width < playbackBox.x + playbackBox.width)
  assert.ok(controlsBox.y > playbackBox.y && controlsBox.y + controlsBox.height < playbackBox.y + playbackBox.height)
  const suffix = videoShape === 'portrait' ? '' : '-' + videoShape
  await video.screenshot({ path: `artifacts/canvas-action-bar/video-controls${suffix}.png` })
  await bar.getByRole('button', { name: '暂停视频' }).click()
  const track = await bar.locator('[data-slot="slider"][data-orientation="horizontal"]').boundingBox()
  const y = track.y + track.height / 2
  await expect.poll(() => canvasPlayback.evaluate(media => media.seekable.length && media.seekable.end(0))).toBeGreaterThan(0)
  await page.mouse.click(track.x + track.width * 0.35, y)
  await expect.poll(() => canvasPlayback.evaluate(media => media.currentTime / media.duration)).toBeCloseTo(0.35, 1)
  assert.equal(await canvasPlayback.evaluate(media => media.paused), true)
  await bar.getByRole('button', { name: '取消静音' }).click()
  const volume = bar.getByRole('slider', { name: '视频音量' })
  await expect(volume).toBeVisible()
  const column = await bar.locator('[data-slot="slider"][data-orientation="vertical"]').boundingBox()
  await page.mouse.click(column.x + column.width / 2, column.y + column.height * 0.6)
  await expect.poll(() => canvasPlayback.evaluate(media => media.muted ? 0 : media.volume)).toBeCloseTo(0.4, 1)
  await video.screenshot({ path: `artifacts/canvas-action-bar/video-volume${suffix}.png` })
  await page.mouse.down()
  await page.mouse.move(column.x + column.width / 2, column.y + column.height * 0.25, { steps: 5 })
  await page.mouse.up()
  await expect.poll(() => canvasPlayback.evaluate(media => media.volume)).toBeCloseTo(0.75, 1)
  await bar.getByRole('button', { name: '静音', exact: true }).click()
  await bar.getByRole('button', { name: '播放视频' }).click()
  await expect.poll(() => canvasPlayback.evaluate(media => !media.paused && media.muted)).toBe(true)
  await page.mouse.move(track.x + track.width * 0.2, y)
  await page.mouse.down()
  await page.mouse.move(track.x + track.width * 0.7, y, { steps: 5 })
  assert.equal(await canvasPlayback.evaluate(media => media.paused), true)
  await page.mouse.up()
  await expect.poll(() => canvasPlayback.evaluate(media => media.paused)).toBe(false)
  await page.mouse.down()
  await page.mouse.move(initialBox.x - 30, y, { steps: 6 })
  await expect(canvasPlayback).toHaveCount(1)
  await page.mouse.up()
  await expect(canvasPlayback).toBeHidden()
  assert.equal(await canvasPlayback.evaluate(media => media.paused && media.muted), true)
  await expect(bar).toHaveCount(0)
  assert.deepEqual(await surface.boundingBox(), initialBox)
  assert.equal(savedBatches.length, 0)
  // 画面主体仍可正常拖动，参考卡沿用当前的静态缩略图和播放标记。
  await surface.hover()
  await page.mouse.down()
  await page.mouse.move(initialBox.x + initialBox.width / 2 + 45, initialBox.y + initialBox.height / 2, { steps: 8 })
  await page.mouse.up()
  await expect.poll(async () => (await surface.boundingBox()).x).toBeGreaterThan(initialBox.x + 25)
  await audio.click()
  const card = page.locator('.tc-task-node__upstream-reference-card')
  await expect(card).toHaveCount(1)
  await card.hover()
  await expect(card.locator('.tc-task-node__upstream-reference-play')).toBeVisible()
  await expect(page.locator('video:visible')).toHaveCount(0)
  await page.screenshot({ path: `artifacts/canvas-action-bar/references-video-hover${suffix}.png` })
}

// 在隔离生产页面验证节点交互、连线菜单、视频缓存、引用保存刷新、尺寸、上传替换和会话审核图标。
async function verifyCanvasToolbar(browser) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  // 在浏览器内构造本地日期，避免运行脚本的 Node 时区影响筛选基准。
  await page.clock.setFixedTime(await page.evaluate(() => new Date(2026, 10, 13, 12).getTime()))
  const errors = []
  const unexpected = []
  const videoRequests = []
  const taskStreamRequests = []
  const executionRequests = []
  const generationRequests = []
  const jobQueries = []
  const auditBatches = []
  let releaseAuditQuery
  // 暂停文本 Job 回执，让排队阶段的操作条显隐可以稳定验证。
  let releaseDragSubmission
  let releaseRegenerateSubmission
  let releaseTextJob
  const textJobGate = new Promise(resolve => { releaseTextJob = resolve })
  const chatDone = process.argv.includes('--chat-done')
  const chatUpgrade = process.argv.includes('--chat-upgrade') || chatDone
  let chatCurrentRun = { runId: 'chat-run', waiting: true, pendingAsk: true }
  let chatAnswered = false
  const chatResumes = [], chatEvents = [], chatPosts = []
  // 历史与续接共用完整 QA 卡片；回答后只展示逐题中文答案，其他工具结果仍保留。
  const chatMessage = () => ({ id: 'chat-answer', runId: 'chat-run', role: 'assistant', index: 1, createdAt: '2026-11-13T03:00:00Z', parts: [
    { type: 'text', partIndex: 1, content: '请确认画面风格' },
    { type: 'tool', partIndex: 2, toolCallId: 'qa-tool', toolName: 'ask_user', status: 'succeeded', input: {}, output: {}, outputPreview: chatAnswered ? JSON.stringify({ answers: { style: 'surreal_3d' } }) : '', errorMessage: null, startedAt: null, finishedAt: null, durationMs: null,
      ask: { sourceToolCallId: 'qa-tool', actionId: chatAnswered ? null : 'qa-action', status: chatAnswered ? 'answered' : 'awaiting', expiresAt: Date.now() + 86400000,
        questions: [{ id: 'style', header: '风格', question: '请选择风格', options: [{ label: '超现实3D艺术风（奇幻解构）', value: 'surreal_3d' }], multiSelect: false }], ...(chatAnswered ? { answers: { style: 'surreal_3d' } } : {}) } },
  ] })
  let reads = 0
  const uploadedFiles = new Map()
  let releaseReferenceResults
  const referenceResults = new Promise(resolve => { releaseReferenceResults = resolve })
  const savedBatches = []
  let uploads = 0
  let releaseSizeUpload
  let releaseSizeJob
  const sizeFiles = new Map()
  let assetReads = 0
  const archiveRequests = []
  const hiddenAssetIds = new Set()
  const hideRequests = []
  let expandArchive = false
  // 尺寸和播放专项录制 MP4，播放专项使用与封面同比例的暗色视频，方便复核白色控件和渐变。
  const hoverVideoBytes = videoHover || mediaGeneration || videoActions || (manualRegenerate && regenerateKind === 'video') ? Buffer.from(await page.evaluate(async ({ mimeType, size }) => {
    const canvas = document.createElement('canvas')
    canvas.width = size ? size[0] / 2 : 32
    canvas.height = size ? size[1] / 2 : 32
    const context = canvas.getContext('2d')
    if (!context) throw new Error('无法创建视频夹具画布')
    // 让画面可随进度辨认变化，其他场景保留原有小尺寸交替色块。
    function drawFrame(frame) {
      if (size) {
        const x = canvas.width * (0.5 + 0.28 * Math.sin(frame / 6))
        const y = canvas.height / 2
        const glow = context.createRadialGradient(x, y, 0, x, y, y)
        glow.addColorStop(0, '#93ecff')
        glow.addColorStop(0.22, '#245eff')
        glow.addColorStop(0.64, '#101652')
        glow.addColorStop(1, '#050510')
        context.fillStyle = glow
      } else context.fillStyle = frame % 2 ? '#22c55e' : '#ef4444'
      context.fillRect(0, 0, canvas.width, canvas.height)
    }
    drawFrame(0)
    const stream = canvas.captureStream(12)
    const chunks = []
    const recorder = new MediaRecorder(stream, { mimeType })
    await new Promise((resolve, reject) => {
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data) }
      recorder.onerror = () => reject(new Error('视频夹具录制失败'))
      recorder.onstop = resolve
      recorder.start()
      let frame = 0
      const animation = setInterval(() => drawFrame(++frame), 80)
      setTimeout(() => {
        clearInterval(animation)
        recorder.stop()
        stream.getTracks().forEach(track => track.stop())
      }, size ? 3200 : 1200)
    })
    return Array.from(new Uint8Array(await new Blob(chunks, { type: mimeType }).arrayBuffer()))
  }, { mimeType: mediaStageSize || videoHover ? 'video/mp4' : 'video/webm', size: videoHover && videoSize })) : null
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => {
    // 从网络发起处记录，避免未进入已配置路由的音频生成或审核请求漏计。
    const pathname = new URL(request.url()).pathname
    if (pathname.includes('/canvas/generate/') || pathname.includes('/canvas/jobs/') || pathname.includes('/asset-registration-batches') || pathname.startsWith('/api/tasks')) executionRequests.push(pathname)
    if (new URL(request.url()).pathname === '/api/tasks/stream') taskStreamRequests.push(request.url())
  })
  await page.route('**/*', async route => {
    const url = new URL(route.request().url())
    // 仅显式指定时放行这两个用户素材地址，其余外部请求仍拦截，业务服务继续隔离。
    if (referenceImageBase && [referenceImageBase + '.png', referenceImageBase + '_preview.png'].includes(url.href)) return route.continue()
    if (url.origin !== new URL(base).origin) return route.abort()
    if (chatFaceAudit && url.pathname.includes('/asset-registration-batches')) return route.abort()
    if (faceAudit && url.pathname === '/asset/v1/byteplus/asset-registration-batches') {
      const body = route.request().postDataJSON()
      assert.equal(body.storageProvider, 'GCS')
      auditBatches.push(body.items)
      return route.fulfill({ json: { code: 200, data: { batchId: `audit-${auditBatches.length}` } } })
    }
    if (faceAudit && url.pathname.startsWith('/asset/v1/byteplus/asset-registration-batches/')) {
      await new Promise(resolve => { releaseAuditQuery = resolve })
      return route.fulfill({ json: { code: 200, data: { items: auditBatches.at(-1).map(sourceUrl => ({ sourceUrl,
        status: auditBatches.length === 1 && sourceUrl.endsWith('/side') ? 'FAILED' : 'SUCCESS', errorMsg: '侧面人脸不清晰' })) } } })
    }
    if (url.pathname === '/archive-audio.wav') return route.fulfill({ contentType: 'audio/wav', body: Buffer.from('UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=', 'base64') })
    if (videoHover && url.pathname === '/hover-video.mp4') {
      videoRequests.push({ query: url.search, range: route.request().headers().range })
      // 浏览器只会在资源支持分段读取时开放这段录制视频的跳转范围。
      const range = route.request().headers().range?.match(/^bytes=(\d+)-(\d*)$/)
      const start = range ? Number(range[1]) : 0
      const end = range?.[2] ? Number(range[2]) : hoverVideoBytes.length - 1
      return route.fulfill({ status: range ? 206 : 200, contentType: 'video/mp4',
        headers: { 'Accept-Ranges': 'bytes', ...(range && { 'Content-Range': `bytes ${start}-${end}/${hoverVideoBytes.length}` }) },
        body: hoverVideoBytes.subarray(start, end + 1) })
    }
    if (hoverVideoBytes && url.pathname === '/reference-hover.webm') return route.fulfill({ contentType: mediaStageSize ? 'video/mp4' : 'video/webm', body: hoverVideoBytes })
    if (url.pathname === '/imagestudio/imgapi/v1/canvas/config') return route.fulfill({ json: { code: 200, message: '', data: config } })
    if (url.pathname === '/imagestudio/imgapi/v1/canvas/config/models') return route.fulfill({ json: { code: 200, message: '', data: { version: 'test', generated_at: '', models: [
      { id: 'gemini-flash', name: 'Gemini Flash', description: '', node_type: 'text', require_face_audit: false, params: [], materials: {} },
      // 媒体目录故意不声明 enable_audio，验证发送仍保留节点原有参数。
      { id: regenerateUploadReference ? 'google-gemini-3.1-flash-image' : 'image-model', name: '图片模型', description: '', node_type: 'image', require_face_audit: false,
        params: regenerateSubmit ? [{ key: 'aspect_ratio', name: '画面比例', options: [{ name: '1:1', value: '1:1' }, { name: '16:9', value: '16:9' }], default: '1:1' }, { key: 'resolution', name: '分辨率', options: [{ name: '1K', value: '1K' }, { name: '2K', value: '2K' }], default: '1K' }] : [], materials: {} },
      { id: 'video-model', name: '视频模型', description: '', node_type: 'video', require_face_audit: faceAudit || chatFaceAudit, capabilities: {
        text_to_video: { name: '文生视频', show_in_chat: chatFaceAudit || process.argv.includes('--reference-thumbnail'),
          params: regenerateSubmit ? [{ key: 'duration_seconds', name: '时长', options: [{ name: 4, value: 4 }, { name: 6, value: 6 }], default: 4 }, { key: 'resolution', name: '分辨率', options: [{ name: '720p', value: '720p' }, { name: '1080p', value: '1080p' }], default: '720p' }] : [{ key: 'duration_seconds', name: '时长', options: [{ name: 'null', value: null }, { name: 6, value: 6 }], default: null }],
          materials: faceAudit || chatFaceAudit || nodeSkillSelection || process.argv.includes('--reference-thumbnail') ? { image: { min: 1, max: 2 }, entity: { min: 0, max: 1 } } : {} },
        ...(videoActions ? {
          multi_reference_to_video: { name: '全能参考', materials: { video: { min: 1, max: 3 } } },
          video_edit: { name: '视频编辑', params: [{ key: 'resolution', name: '分辨率', options: [{ name: '720p', value: '720p' }], default: '720p' }], materials: { video: { min: 1, max: 1 } } },
          video_extension: { name: '视频延长', params: [{ key: 'duration_seconds', name: '时长', options: [{ name: 5, value: 5 }], default: 5 }], materials: { video: { min: 1, max: 1 } } },
        } : {}),
      } },
    ] } } })
    if (url.pathname === '/imagestudio/imgapi/v1/canvas/config/node-templates') return route.fulfill({ json: { code: 200, message: '', data: { templates } } })
    if ((mediaGeneration || faceAudit || nodeSkillSelection || regenerateSubmit) && /\/canvas\/generate\/(text|image|video)$/.test(url.pathname)) {
      const body = route.request().postDataJSON()
      generationRequests.push({ body, headers: route.request().headers() })
      if (regenerateSubmit) await new Promise(resolve => { releaseRegenerateSubmission = resolve })
      // 审核专项只验证放行请求，明确拒绝生成以保留参考栏供逐项图标检查。
      if (faceAudit || nodeSkillSelection) return route.fulfill({ status: 422, json: { code: 'TEST_STOP', message: '隔离测试已拦截生成' } })
      // 保留受理窗口，检查按钮在收到 jobId 之前已禁用。
      await new Promise(resolve => setTimeout(resolve, 500))
      if (submitFailure) await new Promise(resolve => { releaseDragSubmission = resolve })
      if (submitFailure) return route.fulfill({ status: 422, json: { code: 'INVALID_INPUT', message: '生成参数被拒绝' } })
      return route.fulfill({ json: { code: 200, message: '请求成功', data: { jobId: `job-${body.graph.nodes[0].kind}-${generationRequests.length}` } } })
    }
    if (url.pathname === '/imagestudio/imgapi/v1/canvas/generate/text') {
      generationRequests.push({ body: route.request().postDataJSON(), headers: route.request().headers() })
      return route.fulfill({ json: { code: 200, message: '请求成功', data: { jobId: 'job-text-check' } } })
    }
    if (url.pathname === '/imagestudio/imgapi/v1/canvas/jobs/query') {
      const body = route.request().postDataJSON()
      jobQueries.push(body)
      if (queryFailure) return route.fulfill({ status: 503, json: { code: 503, message: '查询服务不可用' } })
      if (mediaGeneration || regenerateSubmit) {
        const submitted = generationRequests.find(item => `job-${item.body.graph.nodes[0].kind}-${generationRequests.indexOf(item) + 1}` === body.jobIds[0]).body.graph.nodes[0]
        if (mediaStageSize) await new Promise(resolve => { releaseSizeJob = resolve })
        // 视频错误字段采用本次真实回执样例；图片验证相同的卡片展示契约。
        const error = mediaFailure ? { code: `INVALID_${submitted.kind.toUpperCase()}_ASSET`,
          message: `生成${submitted.kind === 'video' ? '视频' : '图片'}地址、大小或内容无效${submitted.kind === 'image' ? '\n'.concat('长错误信息换行与滚动验证。'.repeat(100)) : ''}`, retryable: false, keys: null } : null
        const state = mediaFailure ? 'failed' : 'success'
        const result = { id: `result-${submitted.kind}`, mediaType: submitted.kind,
          ...(mediaStageSize ? submitted.kind === 'image' ? { width: 1280, height: 720 } : { width: 720, height: 1280 } : {}),
          httpUrl: submitted.kind === 'video' ? new URL('/reference-hover.webm', base).href : base + '/logo.png',
          thumbnailUrl: mediaStageSize ? new URL(submitted.kind === 'image' ? '/stage-wide.svg' : '/stage-tall.svg', base).href : base + '/logo.png', size: 2.5 }
        return route.fulfill({ json: { code: 200, data: { items: [{ flowId: body.flowId, jobId: body.jobIds[0], nodeId: submitted.id,
          kind: submitted.kind, state, error, createdAt: project.createdAt, updatedAt: project.updatedAt,
          resultGraph: { nodes: [{ ...submitted, position: { x: null, y: null }, size: { width: null, height: null },
            status: { state, jobId: body.jobIds[0], error }, content: mediaFailure ? { selectedResultId: null, results: [] } : { selectedResultId: result.id, results: [result] } }] },
        }], notFound: [] } } })
      }
      if (process.argv.includes('--text-try')) await textJobGate
      const submitted = generationRequests[0]?.body.graph.nodes[0]
      assert.ok(submitted, '查询前必须已提交文本任务')
      return route.fulfill({ json: { code: 200, message: '请求成功', data: { items: [{
        flowId: body.flowId, jobId: 'job-text-check', nodeId: submitted.id, kind: 'text', state: 'success', error: null,
        resultGraph: { nodes: [{ ...submitted, position: { x: null, y: null }, size: { width: null, height: null },
          status: { state: 'success', jobId: 'job-text-check', error: null },
          content: { selectedResultId: 'result-text-check', results: [{ id: 'result-text-check', mediaType: 'text', text: '<h2>已生成的产品介绍</h2><p><strong>核心任务：</strong>展示富文本。</p>' }] },
        }] }, createdAt: project.createdAt, updatedAt: project.updatedAt,
      }], notFound: [] } } })
    }
    if (chatUpgrade && url.pathname.endsWith('/chat/resume')) {
      chatResumes.push(route.request().postDataJSON())
      chatAnswered = true
      return route.fulfill({ json: { code: 200, data: { accepted: true } } })
    }
    if (chatUpgrade && url.pathname.endsWith('/chat/events')) {
      chatEvents.push(Object.fromEntries(url.searchParams))
      const message = chatAnswered ? 'event: message\ndata: ' + JSON.stringify({ messageId: 'chat-answer', index: 1, item: chatMessage() }) + '\n\n' : ''
      return route.fulfill({ contentType: 'text/event-stream', body: message + 'event: done\ndata: ' + JSON.stringify({ reason: chatAnswered ? 'finished' : 'awaiting_user' }) + '\n\n' })
    }
    if ((chatUpgrade || chatFaceAudit || process.argv.includes('--reference-thumbnail')) && url.pathname === '/agent-api/v1/agent/canvas/public/agents/chat') {
      // 默认核对拒绝；done 专项在首次拒绝后逐轮返回完整受理与终态。
      chatPosts.push(route.request().postDataJSON())
      if (chatDone && chatPosts.length > 1) {
        const reasons = ['awaiting_user', 'finished', 'aborted', 'error', 'finished']
        const reason = reasons[chatPosts.length - 2]
        const runId = `new-run-${chatPosts.length}`
        chatCurrentRun = reason === 'awaiting_user' ? { runId, waiting: true, pendingAsk: true } : null
        const events = [{ event: 'initial', data: { requestId: chatPosts.at(-1).requestId, runId } },
          { event: 'segment', data: { messageId: `${runId}-answer`, index: 1 } },
          { event: 'done', data: { reason } }]
        return route.fulfill({ contentType: 'text/event-stream', body: events.map(item => `event: ${item.event}\ndata: ${JSON.stringify(item.data)}\n\n`).join('') })
      }
      return route.fulfill({ status: 422, json: { code: 422, msg: '隔离夹具已拦截发送' } })
    }
    if (url.pathname === '/agent-api/v1/agent/canvas/memory/context') return route.fulfill({ json: { code: 200, data: {
      items: chatUpgrade ? [{ id: 'chat-run', runId: 'chat-run', role: 'user', content: '制作海报', createdAt: '2026-11-13T03:00:00Z', skills: [], museRefs: [], museAssets: [] }, chatMessage()] : [],
      nextCursor: null, hasMore: false, total: null, activeRun: chatDone ? chatCurrentRun : chatUpgrade && !chatAnswered ? { runId: 'chat-run', waiting: true, pendingAsk: true } : null,
    } } })
    if (url.pathname === '/agent-api/v1/agent/canvas/skills/tags') return route.fulfill({ json: { code: 200, msg: '请求成功', data: { categories: [] } } })
    if (url.pathname === '/agent-api/v1/agent/canvas/skills/list') {
      const items = nodeSkillSelection ? nodeSkills : []
      if (nodeSkillSelection) assert.deepEqual(route.request().postDataJSON(), { mode: 'video', canvas: true, source: 'node', size: 50 })
      return route.fulfill({ json: { code: 200, msg: '请求成功', data: { items, nextCursor: null, hasMore: false, total: items.length } } })
    }
    // 落点测试会选中空图片或视频，操作区随之请求当前模型的积分预估。
    if (connectionDrop && url.pathname === `/sb-server/client/v1/model-credits/models/${connectionTargetKind}-model/estimate`) {
      return route.fulfill({ json: { code: 200, data: { total: 1 } } })
    }
    if (url.pathname.startsWith('/design/')) return route.continue()
    if (url.pathname === '/asset/v1/projects/page') return route.fulfill({ json: { code: 200, message: '请求成功', data: { items: [project], nextCursor: null } } })
    if (url.pathname === `/asset/v1/projects/${project.id}`) return route.fulfill({ json: { code: 200, data: {
      ...project, version: 0, coverView: null, flows: { items: [{ flowId: 'toolbar-flow', projectId: project.id, name: project.name,
        version: 0, createdAt: project.createdAt, updatedAt: project.updatedAt,
        sessions: { items: [{ sessionId: 'toolbar-session', name: '测试会话', version: 0, createdAt: project.createdAt, updatedAt: project.updatedAt }] } }] },
    } } })
    if (videoHover && url.pathname === '/hover-cover.svg') {
      return route.fulfill({ contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="${videoSize[0]}" height="${videoSize[1]}"><rect width="100%" height="100%" fill="#050510"/></svg>` })
    }
    if (mediaStageSize && ['/stage-wide.svg', '/stage-tall.svg'].includes(url.pathname)) {
      const [width, height] = url.pathname.includes('tall') ? [720, 1280] : [1280, 720]
      return route.fulfill({ contentType: 'image/svg+xml', body: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="${width}" height="${height}" fill="#86b8bf"/></svg>` })
    }
    if (mediaStageSize && url.pathname.startsWith('/stage-upload/')) return route.fulfill({ status: 200, body: '' })
    if (mediaStageSize && url.pathname === '/imagestudio/imgapi/v1/image/upload_result') {
      // 暂停结果回写，检查占位后再返回不同尺寸的正式节点。
      await new Promise(resolve => { releaseSizeUpload = resolve })
      const items = route.request().postDataJSON().asset_ids.map(assetId => {
        const file = sizeFiles.get(assetId)
        const kind = file.file_type
        const httpUrl = kind === 'image' ? base + '/logo.png' : new URL('/reference-hover.webm', base).href
        const uploaded = uploadNode(`stage-upload-${kind}`, kind, file.file_name, { selected_result_id: assetId, results: [{
          id: assetId, asset_id: assetId, media_type: kind, name: file.file_name, http_url: httpUrl,
          thumbnail_url: new URL(kind === 'image' ? '/stage-tall.svg' : '/stage-wide.svg', base).href,
          width: kind === 'image' ? 720 : 1280, height: kind === 'image' ? 1280 : 720, duration_milliseconds: file.duration_milliseconds, duration_seconds: file.duration_seconds,
          resolution: file.resolution, fps: file.fps,
        }] })
        return { asset_id: assetId, http_url: httpUrl, duration_milliseconds: file.duration_milliseconds,
          duration_seconds: file.duration_seconds, resolution: file.resolution, fps: file.fps, result_data: { nodes: [uploaded] } }
      })
      return route.fulfill({ json: { code: 200, data: { items } } })
    }
    if (url.pathname === '/imagestudio/imgapi/v1/image/async_upload') {
      assert.equal(route.request().postDataJSON().is_canva, true)
      const { files } = route.request().postDataJSON()
      assert.equal(files.length, referenceCycle ? 2 : 1)
      assert.equal('file_name' in route.request().postDataJSON(), false)
      for (const file of files) assert.equal('duration' in file, false)
      if (mediaStageSize) {
        const file = route.request().postDataJSON().files[0]
        const assetId = `stage-asset-${++uploads}`
        sizeFiles.set(assetId, file)
        return route.fulfill({ json: { code: 200, data: { items: [{ ...file, asset_id: assetId,
          upload_url: new URL(`/stage-upload/${uploads}`, base).href, content_type: file.file_type === 'image' ? 'image/png' : 'video/mp4',
        }] } } })
      }
      for (const file of files) assert.equal(file.file_type, 'image')
      if (referenceCycle) {
        const items = files.map(file => {
          const assetId = `reference-asset-${++uploads}`
          uploadedFiles.set(assetId, file.file_name)
          return { ...file, asset_id: assetId, upload_url: new URL(`/isolated-upload/${uploads}`, base).href, content_type: 'image/png' }
        })
        return route.fulfill({ json: { code: 200, data: { items } } })
      }
      uploads++
      return route.fulfill({ status: 503, json: { message: '隔离上传失败' } })
    }
    // 延迟缩略图解码后的尺寸变化，复现外框固定而内部加号位置变化的场景。
    if (referenceCycle && url.pathname === '/reference-preview.png') {
      await new Promise(resolve => setTimeout(resolve, 500))
      return route.fulfill({ contentType: 'image/png', body: await readFile(new URL('../public/logo.png', import.meta.url)) })
    }
    if (referenceCycle && url.pathname.startsWith('/isolated-upload/')) return route.fulfill({ status: 200, body: '' })
    if (referenceCycle && url.pathname === '/imagestudio/imgapi/v1/image/upload_result') {
      assert.deepEqual(route.request().postDataJSON().asset_ids, ['reference-asset-1', 'reference-asset-2'])
      // 等占位与连线检查完成再逆序给出回执，验证按资产身份替换节点。
      await referenceResults
      const items = route.request().postDataJSON().asset_ids.reverse().map(assetId => {
        const index = assetId.split('-').at(-1)
        const uploaded = uploadNode(`reference-upload-${index}`, 'image', uploadedFiles.get(assetId), {
          selected_result_id: `result-${index}`, results: [{ id: `result-${index}`, media_type: 'image', asset_id: assetId,
            name: uploadedFiles.get(assetId), http_url: base + '/logo.png', thumbnail_url: new URL('/reference-preview.png', base).href,
            width: 100, height: 100, duration_milliseconds: null, duration_seconds: null, resolution: '100P' }] })
        return { asset_id: assetId, http_url: base + '/logo.png', duration_milliseconds: null, duration_seconds: null,
          resolution: '100P', fps: null, result_data: { nodes: [uploaded] } }
      })
      return route.fulfill({ json: { code: 200, data: { items } } })
    }
    if (url.pathname === '/asset/v1/assets/batch-hide') {
      const body = route.request().postDataJSON()
      hideRequests.push(body)
      body.assetIdList.forEach(id => hiddenAssetIds.add(id))
      return route.fulfill({ json: { code: 200 } })
    }
    // Entity 弹窗定位检查会触发列表读取，返回空页即可验证入口与浮层边界。
    if (url.pathname === '/asset/v1/entity/canvas/page') return route.fulfill({ json: { code: 200, message: '请求成功', data: {
      items: [], next_cursor: null, has_more: false, total: 0,
    } } })
    if (url.pathname === '/asset/v1/page') {
      assetReads++
      const request = route.request()
      const body = request.postDataJSON()
      assert.equal(request.method(), 'POST')
      assert.equal(body.size, 18)
      assert.ok(['asc', 'desc'].includes(body.sortOrder))
      assert.equal(request.headers()['x-menu-path'], new URL(page.url()).pathname)
      assert.deepEqual(Object.keys(body).sort(), ['size', 'sortOrder', ...(body.fileType ? ['fileType'] : []),
        ...(body.startTime ? ['startTime'] : []), ...(body.endTime ? ['endTime'] : []), ...(body.offset ? ['offset'] : [])].sort())
      archiveRequests.push(body)
      const items = archiveAssets.filter(asset => !hiddenAssetIds.has(asset.assetId) && (!body.fileType || body.fileType.includes(asset.fileType))
        && (!body.startTime || asset.createdAt.slice(0, 10) >= body.startTime)
        && (!body.endTime || asset.createdAt.slice(0, 10) <= body.endTime))
      // 窄屏阶段增加卡片，确保分页检查覆盖真实滚动而非短列表。
      const visibleItems = expandArchive ? Array.from({ length: 8 }, (_, index) => items.map(asset => ({ ...asset, assetId: `${asset.assetId}-${index}` }))).flat() : items
      return route.fulfill({ json: { code: 200, message: '请求成功', data: { items: body.offset ? [] : visibleItems, nextOffset: items.length && !body.offset ? 'archive-next' : null } } })
    }
    if (process.argv.includes('--reference-thumbnail') && url.pathname === '/asset/v1/flows/toolbar-flow/nodes/delete') {
      const body = route.request().postDataJSON()
      const ids = new Set(body.nodes.map(item => item.nodeId))
      graph.nodes = graph.nodes.filter(item => !ids.has(item.id))
      for (const item of graph.nodes) {
        item.connections.incoming = item.connections.incoming.filter(ref => !ids.has(ref.id))
        item.connections.outgoing = item.connections.outgoing.filter(ref => !ids.has(ref.id))
      }
      return route.fulfill({ json: { code: 200, data: { flowId: 'toolbar-flow', operationId: body.operationId,
        items: body.nodes.map(item => ({ nodeId: item.nodeId, version: item.version + 1, isDeleted: true })) } } })
    }
    if (url.pathname === '/asset/v1/flows/toolbar-flow/nodes/save') {
      const body = route.request().postDataJSON()
      savedBatches.push(body)
      const items = body.nodeList.flatMap(card => card.data.nodes.map(saved => {
        const version = (graph.nodes.find(node => node.id === saved.id)?.version ?? 0) + 1
        graph.nodes = [...graph.nodes.filter(node => node.id !== saved.id), { ...saved, version }]
        return { nodeId: saved.id, version, isDeleted: false }
      }))
      return route.fulfill({ json: { code: 200, data: { flowId: 'toolbar-flow', operationId: body.operationId, items } } })
    }
    if (url.pathname === '/asset/v1/flows/toolbar-flow') { reads++; return route.fulfill({ json: { code: 200, data: snapshot() } }) }
    if (url.pathname === '/api/flows' && route.request().method() === 'POST') {
      await new Promise(resolve => setTimeout(resolve, 300))
      graph = route.request().postDataJSON().data
      return route.fulfill({ json: flow() })
    }
    if (url.pathname === '/api/flows') return route.fulfill({ json: [flow()] })
    unexpected.push(url.pathname)
    return route.fulfill({ status: 404, json: { message: `未定义测试接口：${url.pathname}` } })
  })
  await installAuthSmokeFixture(page)
  if (process.argv.includes('--expanded-chat') || chatFaceAudit || chatDone) {
    // 还原已展开的左侧抽屉，首个节点必须落在抽屉右侧的可见画布内。
    await page.addInitScript(() => localStorage.setItem('canvas.aiChat.layoutPreference.v1', JSON.stringify({ dockRight: false, mode: 'expanded', expandedWidthPx: 600 })))
  }
  // 画布入口需要明确的画布身份，不依赖已移除的默认画布跳转。
  await page.goto(`${base}/studio?projectId=${project.id}&flowId=toolbar-flow&sessionId=toolbar-session`)
  const toolbar = page.getByRole('toolbar', { name: '画布操作' })
  const viewportToolbar = page.getByRole('toolbar', { name: '画布视图操作', exact: true })
  const nav = page.getByRole('toolbar', { name: '画布导航' })
  const archiveNav = page.getByRole('toolbar', { name: '创作档案操作' })
  await toolbar.waitFor()
  if (manualRegenerate) {
    const sourceId = graph.nodes[0].id
    const original = structuredClone(graph.nodes[0])
    const originalIds = graph.nodes.map(item => item.id)
    const source = page.locator(`.react-flow__node[data-id="${sourceId}"]`)
    await source.click({ position: { x: 8, y: 8 } })
    await page.getByRole('button', { name: '重新生成', exact: true }).click()
    await expect(page.locator('.react-flow__node')).toHaveCount(originalIds.length + 1)
    const copyId = await page.locator(`.react-flow__node${originalIds.map(id => `:not([data-id="${id}"])`).join('')}`).getAttribute('data-id')
    const prompt = page.getByRole('textbox', { name: '节点提示词' })
    await expect(prompt).toContainText(regenerateUploadReference ? '改成大象' : '原来的生成提示词')
    if (regenerateKind !== 'audio' && !regenerateReferences) await expect(page.locator('.control-chips-run')).toBeEnabled()
    // 一条素材记录可以对应多个正文标签，按所有区间的起点逐一核对身份和缩略图。
    const verifyReferenceDisplay = async () => {
      const tokens = prompt.locator('[data-reference-name]')
      const positions = original.inputs.media_inputs.flatMap(ref => ref.range.map(([start]) => ({ ...ref, start })))
        .sort((left, right) => left.start - right.start)
      const expectedNames = positions.map(ref => ref.name)
      await expect(tokens).toHaveCount(expectedNames.length)
      assert.deepEqual(await tokens.evaluateAll(items => items.map(item => item.dataset.referenceName)), expectedNames)
      const identities = await prompt.evaluate(element => element.editor.getJSON().content[0].content
        .filter(item => item.type === 'chatReference').map(item => item.attrs.sourceKey))
      assert.deepEqual(identities, positions.map(ref => ref.id), '标签按来源画布节点 ID 绑定')
      for (const [index, ref] of positions.entries()) {
        const upstream = graph.nodes.find(item => item.id === ref.id)
        const result = upstream.content.results.find(item => item.id === upstream.content.selectedResultId)
        await expect(tokens.nth(index).locator('img')).toHaveAttribute('src', (result.thumbnailUrl || result.httpUrl).trim())
      }
      await expect.poll(() => tokens.locator('img').evaluateAll((images, count) => images.length === count && images.every(img => img.complete && img.naturalWidth > 0), expectedNames.length)).toBe(true)
      assert.deepEqual(graph.nodes.find(item => item.id === copyId).inputs.media_inputs, original.inputs.media_inputs)
    }
    await expect.poll(() => graph.nodes.length).toBe(originalIds.length + 1)
    if (regenerateReferences) await verifyReferenceDisplay()
    if (regenerateUploadReference) {
      // 原节点重新选中会清空副本的菜单候选，再选副本必须重新显示原素材图片。
      await source.click({ position: { x: 8, y: 8 } })
      await page.locator(`.react-flow__node[data-id="${copyId}"]`).click({ position: { x: 8, y: 8 } })
      await verifyReferenceDisplay()
    }
    assert.equal(graph.nodes.find(item => item.id === copyId).status.state, 'idle')
    assert.deepEqual(graph.nodes.find(item => item.id === copyId).content.results, [])
    assert.equal(generationRequests.length, 0, '副本落图及自动保存不触发生成')
    assert.equal(jobQueries.length, 0)
    assert.deepEqual(executionRequests, [], '复制和自动保存不生成、不审核、不查询任务')
    // 保存后刷新仍是待生成副本，输入框重新挂载回填原提示词。
    await page.reload()
    await page.locator(`.react-flow__node[data-id="${copyId}"]`).click({ position: { x: 8, y: 8 } })
    await expect(prompt).toContainText(regenerateUploadReference ? '改成大象' : '原来的生成提示词')
    assert.equal(generationRequests.length, 0, '刷新不自动生成')
    if (regenerateReferences) {
      await verifyReferenceDisplay()
      assert.equal(graph.nodes.find(item => item.id === copyId).inputs.prompt, original.inputs.prompt)
      assert.deepEqual(graph.nodes.find(item => item.id === sourceId).inputs, original.inputs)
      assert.deepEqual(graph.nodes.find(item => item.id === sourceId).content, original.content)
      assert.deepEqual(executionRequests, [], '引用复制、保存刷新不触发生成或审核')
      assert.deepEqual(unexpected, [])
      assert.deepEqual(errors, [])
      await page.screenshot({ path: `artifacts/canvas-action-bar/regenerate-${regenerateUploadReference ? 'upload-reference' : 'references'}-${regenerateKind}.png` })
      console.log(JSON.stringify({ kind: regenerateKind, uploadReference: regenerateUploadReference, realImage: Boolean(referenceImageBase), referenceTags: original.inputs.media_inputs.flatMap(ref => ref.range).length, thumbnailsLoaded: true, bindingsPreserved: true, saved: true, reloaded: true, originalPreserved: true }))
      await page.close()
      return
    }
    if (regenerateKind !== 'text') {
      // 留出异步副作用窗口，检查刷新与挂载也不会安排任务；不点击发送按钮。
      await page.waitForTimeout(1200)
      assert.deepEqual(executionRequests, [], `${regenerateKind} 刷新后仍无生成、审核或任务查询`)
      assert.deepEqual(graph.nodes.find(item => item.id === sourceId).content, original.content)
      const savedCopy = graph.nodes.find(item => item.id === copyId)
      assert.deepEqual(savedCopy.status, { state: 'idle', jobId: null, error: null })
      assert.deepEqual(savedCopy.content, { selectedResultId: '', results: [] })
      assert.equal(savedCopy.inputs.prompt, original.inputs.prompt)
      assert.equal(savedCopy.inputs.model.id, original.inputs.model.id)
      await expect(page.getByText('当前节点没有已接入的生成接口', { exact: true })).toHaveCount(0)
      await expect(page.getByText('提交中', { exact: true })).toHaveCount(0)
      if (regenerateSubmit) {
        const updatedPrompt = `修改后的${regenerateKind === 'image' ? '图片' : '视频'}提示词`
        const expectedParameters = regenerateKind === 'image'
          ? { aspectRatio: '16:9', resolution: '2K' } : { durationSeconds: 6, resolution: '1080p' }
        await prompt.fill(updatedPrompt)
        await page.getByRole('button', { name: /^生成参数，/ }).click()
        if (regenerateKind === 'image') {
          await page.getByRole('button', { name: '16:9', exact: true }).click()
          await page.getByRole('button', { name: '2K', exact: true }).click()
        } else {
          await page.getByRole('slider', { name: '时长', exact: true }).press('End')
          await page.getByRole('button', { name: '1080p', exact: true }).click()
        }
        await page.keyboard.press('Escape')
        assert.deepEqual(executionRequests, [], '修改提示词及参数本身不提交')
        const send = page.locator('.control-chips-run')
        const sendBounds = await send.boundingBox()
        await send.click()
        await expect.poll(() => generationRequests.length).toBe(1)
        await expect(send).toBeDisabled()
        // 接口保持未受理，再点同一按钮位置，核对加载期间不会重复提交。
        await page.mouse.click(sendBounds.x + sendBounds.width / 2, sendBounds.y + sendBounds.height / 2)
        assert.equal(generationRequests.length, 1)
        const request = generationRequests[0]
        assert.equal(request.body.graph.nodes.length, 1)
        const submitted = request.body.graph.nodes[0]
        assert.equal(submitted.id, copyId)
        assert.equal(submitted.kind, regenerateKind)
        assert.equal(submitted.inputs.prompt, updatedPrompt)
        assert.deepEqual(submitted.inputs.parameters, expectedParameters)
        assert.ok(request.headers['idempotency-key'])
        assert.deepEqual(graph.nodes.find(item => item.id === sourceId).inputs, original.inputs)
        releaseRegenerateSubmission()
        await expect.poll(() => graph.nodes.find(item => item.id === copyId)?.status.state).toBe('success')
        assert.deepEqual(graph.nodes.find(item => item.id === copyId).inputs.parameters, expectedParameters)
        await page.reload()
        await expect(page.locator(`.react-flow__node[data-id="${copyId}"]`)).toBeVisible()
        await page.waitForTimeout(1200)
        assert.equal(generationRequests.length, 1, '成功回写和刷新不重发生成')
        assert.equal(executionRequests.filter(path => path.includes('/canvas/generate/')).length, 1)
        assert.deepEqual(graph.nodes.find(item => item.id === sourceId).content, original.content)
        assert.deepEqual(unexpected, [])
        assert.deepEqual(errors, [])
        console.log(JSON.stringify({ kind: regenerateKind, prompt: submitted.inputs.prompt, parameters: submitted.inputs.parameters, generation: generationRequests.length, duplicateClickBlocked: true, saved: true, reloaded: true, originalPreserved: true }))
        await page.close()
        return
      }
      assert.deepEqual(unexpected, [])
      assert.deepEqual(errors, [])
      console.log(JSON.stringify({ kind: regenerateKind, nodes: graph.nodes.length, state: savedCopy.status.state, generation: 0, audit: 0, query: 0, saved: true, reloaded: true, originalPreserved: true }))
      await page.close()
      return
    }
    await prompt.fill('用户修改后的生成提示词')
    await source.click()
    await page.locator(`.react-flow__node[data-id="${copyId}"]`).click()
    await expect(prompt).toContainText('用户修改后的生成提示词')
    await page.locator('.control-chips-run').click()
    await expect.poll(() => generationRequests.length).toBe(1)
    assert.equal(generationRequests[0].body.graph.nodes[0].id, copyId)
    assert.equal(generationRequests[0].body.graph.nodes[0].inputs.prompt, '用户修改后的生成提示词')
    await expect(page.locator(`.react-flow__node[data-id="${copyId}"] .tc-task-node__text-preview`)).toContainText('已生成的产品介绍')
    await expect(source.locator('.tc-task-node__text-preview')).toContainText('保留原节点正文')
    assert.equal(generationRequests.length, 1)
    assert.deepEqual(unexpected, [])
    assert.deepEqual(errors, [])
    console.log('重新生成仅复制、提示词回填、自动保存与刷新零生成、编辑草稿及手动单次发送通过。')
    await page.close()
    return
  }
  if (nodeSkillSelection) {
    await verifyNodeSkillSelection(page, savedBatches, generationRequests)
    assert.deepEqual(errors, [], 'Skill 选择没有页面异常')
    assert.deepEqual(unexpected, [], 'Skill 保存与生成没有未预期请求')
    console.log(JSON.stringify({ ok: true, scenario: 'node-skill', mouse: true, enter: true, tab: true, referencePreserved: true, crossNodeBlur: true,
      savedFullSkill: true, reload: true, generatedFullSkill: true, clearedSkills: true }))
    await page.close()
    return
  }
  if (textUpstream) {
    const target = page.locator('.react-flow__node[data-id="text-check"]')
    const source = page.locator('.react-flow__node[data-id="upstream-check"]')
    const panel = page.locator('.canvas-node-bottom-panel')
    const prompt = page.getByRole('textbox', { name: '节点提示词' })
    for (const kind of ['text', 'image', 'video', 'audio', 'entity']) {
      const upstream = node('upstream-check', kind, 120)
      upstream.connections.outgoing = [{ id: 'text-check', role: kind, order: 0 }]
      // 五类来源均无结果；空 Entity 也不能被旧的 entity_id 有效性判断拦住。
      if (kind === 'entity') upstream.content.entityObjects.entity_id = ''
      const targetData = { ...node('text-check', 'text', 620), inputs: { ...textGraphNode.inputs },
        connections: { incoming: [{ id: upstream.id, role: kind, order: 0 }], outgoing: [] } }
      graph.nodes = [upstream, targetData]
      await page.reload()
      await target.click()
      await expect(panel).toBeVisible()
      await expect(target.locator('[data-canvas-try-actions]')).toHaveCount(0)
      if (kind === 'text') {
        // 空入线已打开；随后新增或清空正文不改变下游已打开的面板。
        await source.getByRole('button', { name: '自己编写内容' }).click()
        await source.locator('[contenteditable="true"]').fill('上游新增正文')
        await source.getByRole('button', { name: '保存', exact: true }).click()
        await target.click()
      }
      await expect(panel).toBeVisible()
      await expect(target.locator('[data-canvas-try-actions]')).toHaveCount(0)
      await expect(page.locator('.canvas-node-top-toolbar')).toHaveCount(0)
      await prompt.fill('保留当前生成草稿')
      // 选择卡片边角，避开 Entity 主图的预览点击热区。
      await source.click({ position: { x: 4, y: 4 } })
      // 从未选中状态连续双击：首击显示操作区后，第二击也不能绕过限制。
      await target.locator('.tc-task-node__text-preview').dblclick()
      await expect(target.locator('[contenteditable="true"]')).toHaveCount(0)
      await expect(prompt).toContainText('保留当前生成草稿')
      // 已显示操作区时再次双击仍保留面板和草稿，不进入正文编辑。
      await target.locator('.tc-task-node__text-preview').dblclick()
      await expect(target.locator('[contenteditable="true"]')).toHaveCount(0)
      await expect(panel).toBeVisible()
      await expect(prompt).toContainText('保留当前生成草稿')
      if (kind === 'text') {
        await source.locator('.tc-task-node__text-preview').dblclick()
        await source.locator('[contenteditable="true"]').fill('')
        await source.getByRole('button', { name: '保存', exact: true }).click()
        await target.click()
        await expect(panel).toBeVisible()
      }
      await panel.locator('.tc-task-node__upstream-reference-remove').click()
      await expect(page.locator('.react-flow__edge')).toHaveCount(0)
      await expect(panel).toBeVisible()
      await expect(prompt).toContainText('保留当前生成草稿')
      await expect(target.locator('[data-canvas-try-actions]')).toHaveCount(0)
      // 断线撤销／重做仍使用同一面板，不恢复 Try 或丢失草稿。
      await viewportToolbar.click({ position: { x: 2, y: 2 } })
      await page.keyboard.press('Control+z')
      await expect(page.locator('.react-flow__edge')).toHaveCount(1)
      await page.keyboard.press('Control+Shift+z')
      await expect(page.locator('.react-flow__edge')).toHaveCount(0)
      await target.click()
      await expect(panel).toBeVisible()
      await expect(prompt).toContainText('保留当前生成草稿')
      await expect.poll(() => graph.nodes.find(item => item.id === 'text-check').connections.incoming.length).toBe(0)
      if (kind === 'entity') await page.screenshot({ path: 'artifacts/canvas-action-bar/text-upstream.png' })
      await page.reload()
      await target.click()
      await expect(panel).toHaveCount(0)
      await expect(target.locator('[data-canvas-try-actions]')).toBeVisible()
      await target.getByRole('button', { name: '写下描述生成文本' }).click()
      // 文本生成草稿原本仅存在组件内，刷新重新挂载后清空，不新增持久化行为。
      await expect(prompt).toHaveText('')
    }
    assert.deepEqual(generationRequests, [], '显示操作区及输入草稿不能自动提交任务')
    assert.deepEqual(jobQueries, [])
    // 上游任务状态不参与面板显隐；没有真实 jobId 的夹具不会触发任务恢复。
    for (const state of ['queued', 'running', 'error']) {
      const upstream = node('upstream-check', 'text', 120)
      upstream.status = { state, jobId: null, error: state === 'error' ? '上游失败' : null }
      upstream.connections.outgoing = [{ id: 'text-check', role: 'text', order: 0 }]
      graph.nodes = [upstream, { ...node('text-check', 'text', 620), inputs: { ...textGraphNode.inputs },
        connections: { incoming: [{ id: upstream.id, role: 'text', order: 0 }], outgoing: [] } }]
      await page.reload()
      await target.click()
      await expect(panel).toBeVisible()
      await expect(target.locator('[data-canvas-try-actions]')).toHaveCount(0)
    }
    assert.deepEqual(generationRequests, [], '上游状态不能触发自动生成')
    assert.deepEqual(jobQueries, [])
    // 在自动打开的面板中失败后重试，复用现有 Job 回执验证成功后不因上游仍在而重开。
    const upstream = node('upstream-check', 'text', 120)
    upstream.content = { selectedResultId: 'body', results: [{ id: 'body', mediaType: 'text', text: '参考正文' }] }
    upstream.connections.outgoing = [{ id: 'text-check', role: 'text', order: 0 }]
    graph.nodes = [upstream, { ...node('text-check', 'text', 620), inputs: { ...textGraphNode.inputs },
      connections: { incoming: [{ id: upstream.id, role: 'text', order: 0 }], outgoing: [] } }]
    await page.reload()
    await target.click()
    await prompt.fill('根据上游生成文本')
    await page.route('**/imagestudio/imgapi/v1/canvas/generate/text', route => route.fulfill({
      status: 422, json: { code: 'INVALID_INPUT', message: '隔离测试拒绝生成' },
    }), { times: 1 })
    await page.locator('.control-chips-run').click()
    await expect(panel.getByRole('alert')).toBeVisible()
    await expect(prompt).toContainText('根据上游生成文本')
    await expect(page.locator('.control-chips-run')).toBeEnabled()
    await page.locator('.control-chips-run').click()
    await expect.poll(() => jobQueries.length).toBe(1)
    releaseTextJob()
    await expect(target.locator('.tc-task-node__text-preview')).toContainText('已生成的产品介绍')
    await expect(panel).toHaveCount(0)
    await expect(target.locator('[data-canvas-try-actions]')).toHaveCount(0)
    await expect(page.locator('.canvas-node-top-toolbar')).toBeVisible()
    await expect.poll(() => graph.nodes.find(item => item.id === 'text-check').status.state).toBe('success')
    // 成功收起操作区后恢复原双击编辑，不以历史打开状态永久阻止编辑。
    await target.locator('.tc-task-node__text-preview').dblclick()
    await expect(target.locator('[contenteditable="true"]')).toBeVisible()
    await target.locator('[contenteditable="true"]').press('Escape')
    await expect(panel).toHaveCount(0)
    await page.reload()
    await target.click()
    await expect(panel).toHaveCount(0)
    await expect(target.locator('.tc-task-node__text-preview')).toContainText('已生成的产品介绍')
    assert.deepEqual(unexpected, [])
    assert.deepEqual(errors, [])
    console.log('五类空上游入线自动打开、操作区可见时双击拦截、首击选中后双击拦截、上游任务状态、断线保留、刷新重判、生成失败重试／成功关闭及双击恢复通过。')
    return
  }
  if (connectionDrop) {
    const source = page.locator('.react-flow__node[data-id="image-check"]')
    const target = page.locator('.react-flow__node[data-id="video-check"]')
    const edges = page.locator('.react-flow__edge')
    const menu = page.locator('.tc-canvas__insert-menu')
    // 只点击真实空白底面，避免误选卡片或命中贴边展开的菜单。
    const dismissInsertMenu = async () => {
      await expect(menu).toBeVisible()
      await expect(menu.getByRole('button', { name: '关闭新建节点' })).toHaveCount(0)
      const point = await page.locator('.react-flow__pane').evaluate(pane => {
        const rect = pane.getBoundingClientRect()
        for (let x = rect.left + 80; x < rect.right; x += 100) {
          for (let y = rect.top + 100; y < rect.bottom; y += 100) {
            if (document.elementFromPoint(x, y) === pane) return { x, y }
          }
        }
        throw new Error('找不到可收起连线菜单的画布空白处')
      })
      await page.mouse.click(point.x, point.y)
      await expect(menu).toHaveCount(0)
    }
    // 每次重新测量屏幕位置，覆盖缩放后加号及卡片的真实边界。
    const center = async locator => {
      const rect = await locator.boundingBox()
      assert.ok(rect)
      return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
    }
    // 使用物理鼠标拖线，不派发 Canvas 回调或直接修改浏览器图状态。
    const dragTo = async (point, reverse = false, through) => {
      const start = await center((reverse ? target : source).locator(`.tc-handle--plus.${reverse ? 'target' : 'source'}`))
      await page.mouse.move(start.x, start.y)
      await page.mouse.down()
      if (through) await page.mouse.move(through.x, through.y, { steps: 8 })
      await page.mouse.move(point.x, point.y, { steps: 8 })
      await page.mouse.up()
    }
    // 画布已解绑 Ctrl+Z，选中来源并断开下游，让下一次拖线从无边状态开始。
    const disconnectSource = async () => {
      await expect(edges).toHaveCount(1)
      await expect(menu).toHaveCount(0)
      await source.locator('.canvas-node-shell').click()
      await page.keyboard.press('Alt+BracketRight')
      await expect(edges).toHaveCount(0)
    }
    await expect(target.locator('.canvas-node-shell')).toBeVisible()
    await expect(source.locator('.tc-handle--plus.source')).toBeVisible()
    const card = await target.locator('.canvas-node-shell').boundingBox()
    const input = await target.locator('.tc-handle--plus.target').boundingBox()
    for (const point of [
      { x: input.x - 2, y: input.y + input.height / 2 },
      { x: card.x + card.width / 2, y: card.y + card.height + 2 },
    ]) {
      await dragTo(point)
      await expect(edges).toHaveCount(0)
      await dismissInsertMenu()
    }
    // 先进入卡片触发预览再移出，线条经过卡片也不能连接。
    const inside = await center(target.locator('.canvas-node-shell'))
    const start = await center(source.locator('.tc-handle--plus.source'))
    await page.mouse.move(start.x, start.y)
    await page.mouse.down()
    await page.mouse.move(inside.x, inside.y, { steps: 8 })
    await expect(target.locator('.tc-handle--snap')).toHaveCount(1)
    await page.mouse.move(inside.x, card.y + card.height + 60, { steps: 8 })
    await expect(page.locator('.tc-handle--snap')).toHaveCount(0)
    await page.mouse.up()
    await expect(edges).toHaveCount(0)
    await dismissInsertMenu()
    await dragTo(inside)
    await disconnectSource()
    await dragTo(await center(target.locator('.tc-handle--plus.target')))
    await disconnectSource()
    await dragTo(await center(source.locator('.canvas-node-shell')), true)
    await disconnectSource()
    // 卡片下方参数区是独立面板，选中后从其内部松手不得连到卡片。
    if (connectionTargetKind === 'video' || connectionTargetKind === 'image') {
      await target.locator('.canvas-node-shell').click()
      const bottom = page.locator('.canvas-node-bottom-panel')
      await expect(bottom).toBeVisible()
      await dragTo(await center(bottom))
      await expect(edges).toHaveCount(0)
      await dismissInsertMenu()
    }
    // 使用真实视图按钮改变缩放，再按测量后的卡片正文连接。
    await viewportToolbar.getByRole('button', { name: '缩小', exact: true }).click()
    await page.waitForTimeout(200)
    await dragTo(await center(target.locator('.canvas-node-shell')))
    await disconnectSource()
    await page.screenshot({ path: `artifacts/canvas-action-bar/connection-drop-${connectionTargetKind}.png` })
    assert.deepEqual(errors, [])
    assert.deepEqual(unexpected, [])
    console.log(`精确落线 ${connectionTargetKind} 通过：加号／正文／反向／缩放可连接；邻近空白、穿过卡片、移出预览不连并保留插入菜单；图片／视频额外检查下方参数区。`)
    return
  }
  if (chatFaceAudit) {
    const panel = page.locator('.tc-ai-chat--expanded')
    // 从真实节点入口加入两份素材，用要求审核的视频模型验证 Chat 可直接发送。
    const expand = page.getByRole('button', { name: '展开 AI 对话', exact: true })
    await expand.click()
    await expect(panel).toBeVisible()
    await expect(page.locator('.react-flow__node[data-id="image-check"]')).toHaveCount(1)
    await page.evaluate(() => {
      for (const nodeId of ['image-check', 'entity-check']) window.dispatchEvent(new CustomEvent('aideaon:add-node-to-chat', { detail: { nodeId }, cancelable: true }))
    })
    const mode = panel.getByRole('button', { name: '切换对话模式，当前Agent', exact: true })
    if (await mode.count()) {
      await mode.click()
      await page.getByRole('menuitemradio', { name: /^视频/ }).click()
    }
    await panel.getByRole('textbox', { name: '创作需求', exact: true }).fill('使用图片和角色生成视频')
    await expect(panel.locator('[aria-label="人脸审核通过"]')).toHaveCount(1)
    await panel.getByRole('button', { name: '查看主体审核：entity节点', exact: true }).click()
    const details = page.locator('[data-slot="popover-content"]').filter({ hasText: 'entity节点 · 人脸审核' })
    await expect(details).toContainText('主图已通过')
    await expect(details).toContainText('衍生图未通过审核')
    await page.keyboard.press('Escape')
    await expect(details).toBeHidden()
    await panel.getByRole('button', { name: '发送', exact: true }).click()
    await expect.poll(() => chatPosts.length).toBe(1)
    assert.deepEqual(executionRequests.filter(path => path.includes('/asset-registration-batches')), [], '不创建或查询审核批次')
    const request = chatPosts[0]
    assert.equal(request.muse_mode, 'video')
    assert.equal(request.generation_options.video.model, 'video-model')
    assert.equal(request.muse_assets.find(item => item.id === 'image-check').content.results[0].is_asset_registered, true)
    assert.deepEqual(request.muse_assets.find(item => item.id === 'entity-check').content.results.map(view => view.is_asset_registered), [true, false])
    await expect(panel.locator('[aria-label="人脸审核通过"]')).toHaveCount(1)
    await page.screenshot({ path: 'artifacts/canvas-action-bar/chat-face-audit-passed.png' })
    assert.deepEqual(unexpected, [])
    assert.deepEqual(errors, [])
    console.log('AI 会话保留审核图标，直接发送并保持原登记标记。')
    return
  }
  if (faceAudit) {
    const card = page.locator('.react-flow__node[data-id="video-check"]')
    await card.click()
    const prompt = page.getByRole('textbox', { name: '节点提示词' })
    await prompt.fill('审核参考素材后生成视频')
    await page.locator('.control-chips-run').click()
    await expect.poll(() => typeof releaseAuditQuery).toBe('function')
    await expect(page.getByRole('button', { name: '人脸审核中', exact: true })).toBeDisabled()
    await expect(prompt).toHaveAttribute('contenteditable', 'false')
    await expect(page.locator('.tc-task-node__upstream-reference-strip [aria-label="人脸审核中"]')).toHaveCount(2)
    assert.deepEqual(await page.locator('.tc-task-node__upstream-reference-strip [aria-label="人脸审核中"]').evaluateAll(elements => elements.map(element => {
      const style = getComputedStyle(element)
      return [style.backgroundColor, style.right, style.bottom]
    })), [['rgba(0, 0, 0, 0)', '0px', '0px'], ['rgba(0, 0, 0, 0)', '0px', '0px']])
    assert.deepEqual(auditBatches, [['gs://audit/image', 'gs://audit/side']])
    assert.equal(generationRequests.length, 0)
    await page.screenshot({ path: 'artifacts/canvas-action-bar/face-audit-processing.png' })
    // 收起再展开仅改变显示，不取消当前批次或新增审核请求。
    await page.locator('.react-flow__node[data-id="image-check"]').click()
    await card.click()
    await expect(page.getByRole('button', { name: '人脸审核中', exact: true })).toBeDisabled()
    releaseAuditQuery()
    releaseAuditQuery = undefined
    await expect(page.locator('.tc-task-node__upstream-reference-strip [aria-label="人脸审核失败：侧面人脸不清晰"]')).toBeVisible()
    await expect(page.locator('.control-chips-run')).toBeEnabled()
    assert.equal(generationRequests.length, 0)
    const entityDetails = page.getByRole('button', { name: '查看主体审核：主体烟测' })
    await entityDetails.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByText('主体烟测 · 人脸审核', { exact: true })).toBeVisible()
    await expect(page.getByText('衍生图 1', { exact: true })).toBeVisible()
    await expect(page.getByText('已通过', { exact: true })).toBeVisible()
    await page.keyboard.press('Escape')
    // 第一轮部分失败也必须保存成功图；刷新清空审核缓存后，靠节点字段跳过成功项。
    await expect.poll(() => graph.nodes.find(item => item.id === 'image-check').isAssetRegistered).toBe(true)
    assert.equal(graph.nodes.find(item => item.id === 'image-check').content.results[0].isAssetRegistered, true)
    assert.notEqual(graph.nodes.find(item => item.id === 'entity-check').isAssetRegistered, true)
    await page.reload()
    await toolbar.waitFor()
    await card.click()
    await expect(page.locator('.tc-task-node__upstream-reference-strip [aria-label="人脸审核通过"]')).toHaveCount(1)
    await prompt.focus()
    await page.keyboard.press('Enter')
    await expect.poll(() => auditBatches.length).toBe(2)
    await expect.poll(() => typeof releaseAuditQuery).toBe('function')
    assert.deepEqual(auditBatches[1], ['gs://audit/side'])
    releaseAuditQuery()
    await expect.poll(() => generationRequests.length).toBe(1)
    await expect(page.locator('.tc-task-node__upstream-reference-strip [aria-label="人脸审核通过"]')).toHaveCount(2)
    await expect(prompt).toContainText('审核参考素材后生成视频')
    assert.deepEqual(generationRequests[0].body.graph.nodes[0].inputs.media_inputs.map(item => item.id), ['image-check', 'entity-check'])
    assert.equal(graph.nodes.find(item => item.id === 'image-check').content.results[0].isAssetRegistered, true)
    assert.equal(graph.nodes.find(item => item.id === 'entity-check').content.entityObjects.multi_views[0].isAssetRegistered, true)
    assert.equal(graph.nodes.find(item => item.id === 'entity-check').isAssetRegistered, true)
    await page.reload()
    await toolbar.waitFor()
    await card.click()
    await expect(page.locator('.tc-task-node__upstream-reference-strip [aria-label="人脸审核通过"]')).toHaveCount(2)
    const passedIcon = page.locator('.tc-task-node__upstream-reference-strip [aria-label="人脸审核通过"]').first()
    assert.deepEqual(await passedIcon.evaluate(element => {
      const style = getComputedStyle(element)
      return [style.backgroundColor, style.right, style.bottom]
    }), ['rgba(0, 0, 0, 0)', '0px', '0px'])
    await page.locator('.control-chips-run').click()
    await expect.poll(() => generationRequests.length).toBe(2)
    assert.equal(auditBatches.length, 2, '刷新后的节点登记字段阻止重复审核')
    await page.setViewportSize({ width: 768, height: 900 })
    await viewportToolbar.getByRole('button', { name: '自适应画布', exact: true }).click()
    await page.mouse.move(10, 50)
    await page.screenshot({ path: 'artifacts/canvas-action-bar/face-audit-passed.png' })
    assert.deepEqual(unexpected, [])
    assert.deepEqual(errors, [])
    console.log('节点审核：透明右下角图标、部分成功回写保存、Entity 逐视图、刷新保留通过状态、Enter 只重审失败项及再次生成免审核通过。')
    return
  }
  if (videoActions) {
    const original = structuredClone(graph.nodes[0])
    for (const [label, capability] of [['视频编辑', 'video_edit'], ['视频延长', 'video_extension']]) {
      const source = page.locator('.react-flow__node[data-id="video-check"]')
      await source.click()
      await page.getByRole('button', { name: label, exact: true }).click()
      const selected = page.locator('.react-flow__node.selected')
      await expect(selected).toHaveCount(1)
      const createdId = await selected.getAttribute('data-id')
      assert.notEqual(createdId, 'video-check')
      await expect(page.getByRole('button', { name: `选择能力，当前${label}`, exact: true })).toBeVisible()
      await expect(page.getByRole('textbox', { name: '节点提示词' })).toHaveText('')
      await expect(page.getByLabel('引用节点：video节点', { exact: true })).toHaveCount(1)
      await expect.poll(() => graph.nodes.find(item => item.id === createdId)?.inputs.capability).toBe(capability)
      const saved = graph.nodes.find(item => item.id === createdId)
      assert.equal(saved.inputs.model.id, 'video-model')
      assert.deepEqual(saved.content.results, [])
      assert.deepEqual(saved.connections.incoming, [{ id: 'video-check', role: 'video', order: 0 }])
      assert.deepEqual(graph.nodes.find(item => item.id === 'video-check').inputs, original.inputs)
      await page.screenshot({ path: `artifacts/canvas-action-bar/${capability}.png` })
      await page.reload()
      await page.locator(`.react-flow__node[data-id="${createdId}"]`).click()
      await expect(page.getByRole('button', { name: `选择能力，当前${label}`, exact: true })).toBeVisible()
    }
    assert.deepEqual(errors, [])
    assert.deepEqual(unexpected, [])
    assert.equal(generationRequests.length, 0)
    console.log('视频编辑、延长：创建下游、继承模型、引用显示、目标模式及保存刷新通过；未触发生成。')
    await page.close()
    return
  }
    // 真实鼠标从各节点正文和名称行拖动，确认红框内的展示区都可移动节点。
    const dragFrom = async (target, node, corner = false) => {
      const before = await node.evaluate(element => element.style.transform)
      const box = await target.boundingBox()
      const nodeBox = await node.boundingBox()
      assert.ok(box && nodeBox, '拖拽热区必须可见')
      const left = Math.max(box.x, nodeBox.x)
      const top = Math.max(box.y, nodeBox.y)
      const right = Math.min(box.x + box.width, nodeBox.x + nodeBox.width)
      const bottom = Math.min(box.y + box.height, nodeBox.y + nodeBox.height)
      assert.ok(right > left && bottom > top, '拖拽点必须位于节点内部')
      const x = corner ? left + 8 : (left + right) / 2
      const y = corner ? top + 8 : (top + bottom) / 2
      await page.mouse.move(x, y)
      await page.mouse.down()
      await page.mouse.move(x + (x > 720 ? -32 : 32), y + 16, { steps: 6 })
      await page.mouse.up()
      return { before, after: await node.evaluate(element => element.style.transform) }
    }
  if (taskStateDrag) {
    const initialNodes = structuredClone(graph.nodes)
    // 使用同一节点身份和固定布局，逐状态验证主内容、错误文字与留白的鼠标拖动。
    for (const state of ['idle', 'queued', 'generating', 'success', 'failed', 'cancelled']) {
      graph.nodes = structuredClone(initialNodes).map(item => ({ ...item,
        status: { state, jobId: null, error: state === 'failed' ? { code: 'GENERATION_FAILED', message: '生成失败，请检查输入', retryable: false } : null },
        content: state === 'success' ? { selectedResultId: 'result', results: [{ id: 'result', mediaType: item.kind,
          ...(item.kind === 'text' ? { text: '正文拖拽验证' } : { httpUrl: item.kind === 'video' ? new URL('/reference-hover.webm', base).href : base + '/logo.png', thumbnailUrl: base + '/logo.png' }) }] } : item.content,
      }))
      await page.reload()
      const draggedPositions = new Map()
      for (const kind of generationKinds) {
        const card = page.locator(`.react-flow__node[data-id="${kind}-check"]`)
        await expect(card).toBeVisible()
        const size = await card.evaluate(element => [element.offsetWidth, element.offsetHeight])
        const shell = card.locator('.canvas-node-shell')
        const targets = state === 'failed' ? [card.getByRole('alert').locator('p'), card.getByRole('alert').locator('code'), card.getByRole('alert').locator('span')] : [shell]
        for (const target of targets) {
          const moved = await dragFrom(target, card)
          assert.notEqual(moved.after, moved.before, `${kind}/${state} 内容区应能拖动`)
        }
        const moved = await dragFrom(shell, card, true)
        assert.notEqual(moved.after, moved.before, `${kind}/${state} 留白应能拖动`)
        assert.deepEqual(await card.evaluate(element => [element.offsetWidth, element.offsetHeight]), size)
        const position = await card.evaluate(element => {
          const transform = new DOMMatrix(element.style.transform)
          return { x: transform.m41, y: transform.m42 }
        })
        await expect.poll(() => graph.nodes.find(item => item.id === `${kind}-check`).position).toEqual(position)
        draggedPositions.set(kind, position)
      }
      await page.reload()
      for (const [kind, position] of draggedPositions) {
        const card = page.locator(`.react-flow__node[data-id="${kind}-check"]`)
        await expect(card).toBeVisible()
        assert.deepEqual(await card.evaluate(element => {
          const transform = new DOMMatrix(element.style.transform)
          return { x: transform.m41, y: transform.m42 }
        }), position, '拖动位置保存后刷新保持一致')
      }
    }
    assert.deepEqual(errors, [])
    assert.deepEqual(unexpected, [])
    console.log('三类卡片空白、排队、生成中、成功、失败、取消的内容区与留白拖动通过。')
    return
  }
  if (mediaGeneration) {
    for (const kind of generationKinds) {
      const card = page.locator(`.react-flow__node[data-id="${kind}-check"]`)
      await card.click()
      if (kind === 'text') await card.getByRole('button', { name: '写下描述生成文本' }).click()
      // 使用布局尺寸排除画布缩放影响，失败及刷新后都必须保持同一宽高。
      const originalSize = await card.evaluate(element => [element.offsetWidth, element.offsetHeight])
      if (kind !== 'text') assert.deepEqual(originalSize, [460, 360])
      const prompt = page.getByRole('textbox', { name: '节点提示词' })
      if (mediaFailure && kind !== 'text') await expect(card.locator('[data-canvas-try-actions]')).toBeVisible()
      await prompt.fill(`生成${kind}`)
      await page.locator('.control-chips-run').click()
      await expect(page.locator('.control-chips-run')).toBeDisabled()
      await expect(page.getByText('提交中…', { exact: true })).toHaveCount(0)
      if (mediaStageSize) {
        assert.deepEqual(await card.evaluate(el => [el.offsetWidth, el.offsetHeight]), [460, 360])
        await expect.poll(() => typeof releaseSizeJob).toBe('function')
        await expect(card.locator('.tc-task-node__gen-overlay')).toBeVisible()
        assert.deepEqual(await card.evaluate(el => [el.offsetWidth, el.offsetHeight]), [460, 360])
        releaseSizeJob(); releaseSizeJob = undefined
      }
      if (submitFailure) {
        await expect.poll(() => typeof releaseDragSubmission).toBe('function')
        const moved = await dragFrom(card.locator('.canvas-node-shell'), card, true)
        assert.notEqual(moved.after, moved.before, '提交等待期间也可拖动卡片')
        releaseDragSubmission()
        releaseDragSubmission = undefined
      }
      if (requestFailure) {
        await expect(card.getByRole('alert')).toContainText(submitFailure ? 'INVALID_INPUT' : '503')
        const moved = await dragFrom(card.getByRole('alert').locator('p').first(), card)
        assert.notEqual(moved.after, moved.before, '请求异常文字可起拖')
        await expect(card.getByRole('alert')).toContainText(submitFailure ? '生成参数被拒绝' : '查询服务不可用')
        await expect(card.locator('.tc-task-node__gen-overlay')).toHaveCount(0)
        await expect(page.locator('.control-chips-run')).toBeEnabled()
        assert.deepEqual(await card.evaluate(element => [element.offsetWidth, element.offsetHeight]), originalSize)
        if (queryFailure) {
          const requestsBeforeRefresh = generationRequests.length
          const queriesBeforeRefresh = jobQueries.length
          await page.reload()
          await expect(card.getByRole('alert')).toContainText('503')
          await card.click()
          await expect(page.locator('.control-chips-run')).toBeEnabled()
          await page.waitForTimeout(3500)
          assert.equal(jobQueries.length, queriesBeforeRefresh, '刷新不重新查询已停止的 Job')
          assert.equal(generationRequests.length, requestsBeforeRefresh, '刷新不重放生成')
          await prompt.fill(`修改后${kind}`)
          await page.locator('.control-chips-run').click()
          await expect.poll(() => generationRequests.length).toBe(requestsBeforeRefresh + 1)
          const request = generationRequests.at(-1)
          assert.equal(request.body.graph.nodes[0].inputs.prompt, `修改后${kind}`)
          assert.deepEqual(request.body.graph.nodes[0].status, { state: 'idle', jobId: null, error: null })
          assert.notEqual(request.headers['idempotency-key'], generationRequests.at(-2).headers['idempotency-key'])
          await expect(card.getByRole('alert')).toContainText('503')
        }
        continue
      }
      await expect.poll(() => graph.nodes.find(item => item.id === `${kind}-check`)?.status.state).toBe(mediaFailure ? 'failed' : 'success')
      if (mediaFailure) {
        await expect(card.getByRole('alert')).toContainText(`生成${kind === 'video' ? '视频' : '图片'}地址、大小或内容无效`)
        await expect(card.getByRole('alert')).toContainText(`INVALID_${kind.toUpperCase()}_ASSET`)
        const moved = await dragFrom(card.getByRole('alert').locator('p'), card)
        assert.notEqual(moved.after, moved.before, '生成失败文字可起拖')
        await expect(card.locator('[data-canvas-try-actions]')).toHaveCount(0)
        await expect(card.locator('.tc-task-node__gen-overlay')).toHaveCount(0)
        await expect(card.getByRole('button', { name: '重试', exact: true })).toBeEnabled()
        await expect(prompt).toContainText(`生成${kind}`)
        assert.deepEqual(await card.evaluate(element => [element.offsetWidth, element.offsetHeight]), originalSize)
        const bounds = await card.getByRole('alert').evaluate(element => ({
          width: element.clientWidth, scrollWidth: element.scrollWidth,
          height: element.clientHeight, scrollHeight: element.scrollHeight,
        }))
        assert.ok(bounds.scrollWidth <= bounds.width, '长错误不能造成横向溢出')
        if (kind === 'image') {
          assert.ok(bounds.scrollHeight > bounds.height, '长错误在固定高度内滚动')
          const transform = await card.evaluate(element => element.style.transform)
          const viewportTransform = await page.locator('.react-flow__viewport').evaluate(element => element.style.transform)
          await card.getByRole('alert').hover()
          await page.mouse.wheel(0, 5000)
          await expect.poll(() => card.getByRole('alert').evaluate(element => element.scrollTop)).toBeGreaterThan(0)
          assert.equal(await card.evaluate(element => element.style.transform), transform, '滚轮不移动节点')
          assert.equal(await page.locator('.react-flow__viewport').evaluate(element => element.style.transform), viewportTransform, '内部滚动不缩放或平移画布')
          await card.getByRole('alert').evaluate(element => { element.scrollTop = element.scrollHeight })
          await expect(card.getByRole('alert').locator('code')).toBeInViewport()
        }
      } else await expect(page.locator('.canvas-node-bottom-panel')).toHaveCount(0)
      if (mediaStageSize) {
        const preview = card.locator(kind === 'image' ? '.task-node-image__frame img' : '.video-content-player')
        await expect.poll(() => preview.evaluate(el => el.complete && el.naturalWidth > 0)).toBe(true)
        await expect.poll(() => card.evaluate(el => el.offsetWidth)).toBe(kind === 'image' ? 615 : 347)
        const dimensions = await preview.evaluate(el => ({ w: el.offsetWidth, h: el.getBoundingClientRect().height / new DOMMatrix(getComputedStyle(document.querySelector('.react-flow__viewport')).transform).a, ratio: el.naturalHeight / el.naturalWidth }))
        assert.ok(Math.abs(dimensions.h - dimensions.w * dimensions.ratio) < 1)
      }
      const request = generationRequests.at(-1)
      assert.equal(request.body.capabilityKey, kind === 'text' ? 'text_generate' : 'run_node')
      assert.deepEqual(Object.keys(request.body.graph), ['nodes'])
      assert.ok(request.headers['idempotency-key'])
      if (kind === 'video') {
        assert.equal(request.body.graph.nodes[0].inputs.capability, 'text_to_video')
        // 视频目录仅声明 duration_seconds，不能把其他模型遗留参数带入请求。
        assert.deepEqual(request.body.graph.nodes[0].inputs.parameters, { durationSeconds: null })
      } else {
        assert.ok(!('capability' in request.body.graph.nodes[0].inputs))
        assert.ok(!('parameters' in request.body.graph.nodes[0].inputs), '无参数模型不发送遗留参数')
      }
      await page.reload()
      await expect(card).toBeVisible()
      if (mediaFailure) {
        await expect(card.getByRole('alert')).toContainText(`INVALID_${kind.toUpperCase()}_ASSET`)
        assert.equal(graph.nodes.find(item => item.id === `${kind}-check`).status.error.code, `INVALID_${kind.toUpperCase()}_ASSET`)
        assert.deepEqual(await card.evaluate(element => [element.offsetWidth, element.offsetHeight]), originalSize)
      } else assert.equal(graph.nodes.find(item => item.id === `${kind}-check`).content.selectedResultId, `result-${kind}`)
      if (mediaStageSize) await expect.poll(() => card.evaluate(el => el.offsetWidth)).toBe(kind === 'image' ? 615 : 347)
    }
    if (mediaStageSize) {
      // 后续独立样例不属于前面的 Job，清理隔离浏览器的已完成任务日志，避免恢复旧任务。
      await page.evaluate(() => Object.keys(localStorage).filter(key => key.includes('canvas-jobs')).forEach(key => localStorage.removeItem(key)))
      // 回读保留旧结果的生成中节点，验证外壳与 React Flow 选中框都跟随阶段切换。
      for (const kind of ['image', 'video']) {
        const card = page.locator(`.react-flow__node[data-id="${kind}-check"]`)
        const canvasUrl = page.url()
        // 先卸载页面，避免离开时自动保存覆盖下一阶段的服务端样例。
        await page.evaluate(() => window.silentSaveProject())
        await page.goto('about:blank')
        graph.nodes.find(item => item.id === `${kind}-check`).status = { state: 'generating', jobId: null, error: null }
        await page.goto(canvasUrl)
        await expect(card.locator('.tc-task-node__gen-overlay')).toBeVisible()
        assert.deepEqual(await card.evaluate(el => [el.offsetWidth, el.offsetHeight]), [460, 360])
        const preview = card.locator(kind === 'image' ? '.task-node-image__frame img' : '.video-content-player')
        assert.equal(await preview.evaluate(el => getComputedStyle(el).objectFit), 'contain')
        await page.evaluate(() => window.silentSaveProject())
        await page.goto('about:blank')
        graph.nodes.find(item => item.id === `${kind}-check`).status = { state: 'success', jobId: null, error: null }
        await page.goto(canvasUrl)
        await expect(card).toBeVisible()
        await expect.poll(() => card.evaluate(el => el.offsetWidth)).toBe(kind === 'image' ? 615 : 347)
      }
      for (const kind of ['image', 'video']) {
        const name = `stage-size.${kind === 'image' ? 'png' : 'mp4'}`
        const chooser = page.waitForEvent('filechooser')
        await page.getByRole('button', { name: '上传素材', exact: true }).click()
        await (await chooser).setFiles({ name, mimeType: kind === 'image' ? 'image/png' : 'video/mp4',
          buffer: kind === 'image' ? await readFile(new URL('../public/logo.png', import.meta.url)) : hoverVideoBytes })
        await expect.poll(() => typeof releaseSizeUpload).toBe('function')
        const placeholder = page.locator('.react-flow__node').filter({ hasText: name })
        await expect(placeholder).toHaveCount(1)
        assert.deepEqual(await placeholder.evaluate(el => [el.offsetWidth, el.offsetHeight]), [462, 490])
        releaseSizeUpload(); releaseSizeUpload = undefined
        const uploaded = page.locator(`.react-flow__node[data-id="stage-upload-${kind}"]`)
        await expect(uploaded).toBeVisible()
        const preview = uploaded.locator(kind === 'image' ? '.task-node-image__frame img' : '.video-content-player')
        await expect.poll(() => preview.evaluate(el => el.complete && el.naturalWidth > 0)).toBe(true)
        assert.equal(await uploaded.evaluate(el => el.offsetWidth), kind === 'image' ? 347 : 615)
        const dimensions = await preview.evaluate(el => ({ w: el.offsetWidth, h: el.offsetHeight, ratio: el.naturalHeight / el.naturalWidth }))
        assert.ok(Math.abs(dimensions.h - dimensions.w * dimensions.ratio) < 1)
        await page.evaluate(() => window.silentSaveProject())
        assert.deepEqual(graph.nodes.find(item => item.id === `stage-upload-${kind}`).size, { width: 320, height: 208 })
        await page.reload()
        await expect(uploaded).toBeVisible()
        assert.equal(await uploaded.evaluate(el => el.offsetWidth), kind === 'image' ? 347 : 615)
      }
      for (const kind of ['image', 'video']) {
        const before = await page.locator('.react-flow__node').evaluateAll(elements => elements.map(el => el.getAttribute('data-id')))
        await page.getByRole('button', { name: '添加节点', exact: true }).click()
        await page.locator('.add-node-panel').getByRole('button', { name: kind, exact: true }).click()
        await expect.poll(() => page.locator('.react-flow__node').count()).toBe(before.length + 1)
        const id = await page.locator('.react-flow__node').evaluateAll((elements, ids) => elements.map(el => el.getAttribute('data-id')).find(id => !ids.includes(id)), before)
        assert.deepEqual(await page.locator(`.react-flow__node[data-id="${id}"]`).evaluate(el => [el.offsetWidth, el.offsetHeight]), [460, 360])
      }
      console.log('通过：空节点与首次生成保留占位，上传和正式结果按等面积显示，刷新不改写原始协议尺寸。')
    }
    if (requestFailure) await page.waitForTimeout(3500)
    assert.equal(generationRequests.length, generationKinds.length * (queryFailure ? 2 : 1))
    assert.equal(jobQueries.length, submitFailure ? 0 : generationKinds.length * (queryFailure ? 2 : 1))
    assert.deepEqual(requestFailure ? errors.filter(error => !String(error).includes(submitFailure ? '422' : '503')) : errors, [])
    assert.deepEqual(unexpected, [])
    await page.screenshot({ path: `artifacts/canvas-action-bar/${submitFailure ? 'submit-failure' : queryFailure ? 'query-failure' : allGenerationFailure ? 'all-generation-failure' : mediaFailure ? 'media-failure' : 'media-generation'}.png` })
    console.log(requestFailure ? '三类节点请求异常展示、停止加载、操作区解锁及无自动重试通过。' : allGenerationFailure ? '三类节点失败卡片、原尺寸及刷新回读通过。' : mediaFailure ? '图片、视频失败卡片错误码和消息、Try 互斥、无提交文案及刷新回读通过。' : '空图片、空视频发送、提交禁用、Job 回写、参数原值及刷新回读通过。')
    return
  }
  if (chatDone) {
    // 真实页面连发六次：一次拒绝、四种 done 及末次发送，且不存在确认提示和重试入口。
    const panel = page.locator('.tc-ai-chat--expanded')
    await expect(panel).toBeVisible()
    const input = panel.getByRole('textbox', { name: '创作需求', exact: true })
    await expect(input).toHaveAttribute('contenteditable', 'true')
    await panel.getByRole('button', { name: /^切换对话模式/ }).click()
    await page.getByRole('menuitemradio', { name: /^Agent/ }).click()
    await panel.getByRole('button', { name: 'A1：超现实3D艺术风（奇幻解构）', exact: true }).click()
    for (let index = 0; index < 6; index++) {
      await input.fill(`新需求 ${index}`)
      await expect(panel.getByRole('button', { name: '发送', exact: true })).toBeEnabled()
      await input.press('Enter')
      await expect.poll(() => chatPosts.length).toBe(index + 1)
      await expect(input).toHaveAttribute('contenteditable', 'true')
      if (index === 0) {
        await expect(input).toContainText('新需求 0')
        await expect(panel.getByRole('button', { name: '确认', exact: true })).toBeEnabled()
      } else {
        await expect(input).toHaveText('')
        await expect(panel.getByRole('button', { name: '确认', exact: true })).toHaveCount(0)
      }
    }
    await expect(panel.getByRole('button', { name: /同步状态|重试原请求/ })).toHaveCount(0)
    await expect(panel.getByText(/上一条消息是否受理尚不明确/)).toHaveCount(0)
    await page.setViewportSize({ width: 390, height: 900 })
    await page.screenshot({ path: 'artifacts/canvas-action-bar/chat-done-390.png', fullPage: true })
    await page.reload()
    await page.getByRole('button', { name: '展开 AI 对话', exact: true }).click()
    await expect(panel).toBeVisible()
    await expect(panel.getByRole('button', { name: '确认', exact: true })).toHaveCount(0)
    assert.equal(chatPosts.length, 6, '刷新不自动重发')
    assert.equal(chatResumes.length, 0, '主输入不调用 resume')
    assert.deepEqual(unexpected, [])
    assert.deepEqual(errors.filter(error => !String(error).includes('422')), [])
    console.log('四种 done 后直接发送、拒绝保留、旧卡失效及无确认提示通过。')
    return
  }
  if (chatUpgrade) {
    const panel = page.locator('.tc-ai-chat--expanded')
    await expect(panel).toBeVisible()
    // 单题卡直接确认，仍沿用原运行的一次性回答提交。
    await expect(panel.getByText('第 1 / 1 题')).toBeVisible()
    await expect(panel.getByRole('button', { name: '上一题' })).toHaveCount(0)
    await expect(panel.getByRole('button', { name: '下一题' })).toHaveCount(0)
    await expect(panel.getByLabel('自定义回答', { exact: true })).toBeEnabled()
    const mainInput = panel.getByRole('textbox', { name: '创作需求', exact: true })
    await expect(mainInput).toHaveAttribute('contenteditable', 'true')
    await panel.getByRole('button', { name: 'A1：超现实3D艺术风（奇幻解构）', exact: true }).click()
    await panel.getByRole('button', { name: '确认', exact: true }).click()
    await expect(panel.getByText('超现实3D艺术风（奇幻解构）', { exact: true })).toBeVisible()
    const qaToolText = await panel.locator('[data-tool-call-id="qa-tool"]').textContent()
    assert.ok(qaToolText?.includes('请选择风格') && qaToolText.includes('超现实3D艺术风（奇幻解构）'), '已回答卡展示题目和选项中文标签')
    assert.ok(!qaToolText.includes('"answers"') && !qaToolText.includes('surreal_3d') && !qaToolText.includes('已回答'), '已回答卡不展示红框中的重复文案')
    await expect(mainInput).toHaveAttribute('contenteditable', 'true')
    await mainInput.press('Enter')
    assert.equal(chatPosts.length, 0, '空输入按 Enter 不发送')
    assert.equal((await mainInput.innerText()).trim(), '', '空输入按 Enter 不插入换行')
    await mainInput.fill('继续下一轮设计')
    await expect(mainInput).toContainText('继续下一轮设计')
    assert.deepEqual(chatResumes, [{ sessionId: 'toolbar-session', runId: 'chat-run', actionId: 'qa-action', answers: { style: 'surreal_3d' } }])
    assert.equal(chatEvents.length, 1)
    assert.ok(chatEvents.every(item => item.sessionId === 'toolbar-session' && item.runId === 'chat-run'))
    await page.setViewportSize({ width: 390, height: 900 })
    await page.screenshot({ path: 'artifacts/canvas-action-bar/chat-upgrade-390.png', fullPage: true })
    await mainInput.press('Shift+Enter')
    assert.equal(chatPosts.length, 0, 'Shift+Enter 只换行')
    assert.ok((await mainInput.innerText()).includes('\n'), 'Shift+Enter 在富文本正文插入换行')
    await mainInput.press('Enter')
    await expect.poll(() => chatPosts.length).toBe(1)
    assert.equal(chatPosts[0].sessionId, 'toolbar-session')
    assert.ok(chatPosts[0].prompt.startsWith('继续下一轮设计'), 'Enter 提交当前富文本正文')
    assert.deepEqual(unexpected, [])
    assert.deepEqual(errors, [])
    console.log('通过生产页面 Chat 历史 QA 恢复、卡内提交、原运行接回、后端终态、Enter 发送与主输入解锁检查。')
    return
  }
  if (process.argv.includes('--first-empty-node')) {
    await expect(page.locator('.react-flow__node')).toHaveCount(0)
    await page.mouse.move(1000, 500)
    await page.mouse.wheel(640, 360)
    await viewportToolbar.getByRole('button', { name: '放大', exact: true }).click()
    await page.waitForTimeout(300)
    await toolbar.getByRole('button', { name: '添加节点', exact: true }).click()
    await page.locator('.add-node-panel').getByRole('button', { name: 'text' }).click()
    await expect(page.locator('.react-flow__node')).toHaveCount(1)
    await expect.poll(async () => {
      const nodeBounds = await page.locator('.react-flow__node').boundingBox()
      const flowBounds = await page.locator('.react-flow').boundingBox()
      if (!nodeBounds || !flowBounds) return false
      const chatBounds = process.argv.includes('--expanded-chat') ? await page.locator('.tc-ai-chat--expanded').boundingBox() : null
      const visibleLeft = chatBounds ? Math.max(flowBounds.x, chatBounds.x + chatBounds.width) : flowBounds.x
      const centered = Math.abs(nodeBounds.x + nodeBounds.width / 2 - (visibleLeft + flowBounds.x + flowBounds.width) / 2) <= 24
        && Math.abs(nodeBounds.y + nodeBounds.height / 2 - flowBounds.y - flowBounds.height / 2) <= 24
      return centered && nodeBounds.x >= visibleLeft && nodeBounds.y >= flowBounds.y
        && nodeBounds.x + nodeBounds.width <= flowBounds.x + flowBounds.width
        && nodeBounds.y + nodeBounds.height <= flowBounds.y + flowBounds.height
    }).toBe(true)
    assert.deepEqual(errors, [])
    console.log('空画布首次创建的节点位于当前视口内。')
    return
  }
  if (process.argv.includes('--reference-thumbnail')) {
    // 用真实 React Flow 操作区检查 Portal 中的引用标签，不能只验证独立编辑器。
    await page.locator('.react-flow__node[data-id="video-check"]').click()
    const input = page.getByRole('textbox', { name: '节点提示词' })
    const menu = page.locator('[data-chat-material-menu]')
    for (const [index, name] of ['图片1', '图片2'].entries()) {
      await input.press('End')
      await input.pressSequentially('@')
      await expect(menu).toBeVisible()
      await expect(menu.getByRole('option').nth(index).locator('img')).toBeVisible()
      await menu.getByRole('option').nth(index).click()
      const chip = page.locator(`[data-reference-name="${name}"]`)
      await expect(chip).toBeVisible()
      await expect(chip.locator('img')).toBeVisible()
      await expect.poll(() => chip.locator('img').evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true)
    }
    await page.screenshot({ path: 'artifacts/canvas-action-bar/reference-thumbnail.png' })
    // 同一来源再 @ 一次，回读后必须保留两个独立位置，不能借用第三个同名来源。
    await input.press('End')
    await input.pressSequentially('@')
    await menu.getByRole('option').nth(1).click()
    await expect(page.locator('[data-reference-name="图片2"]')).toHaveCount(2)
    // 草稿采用延迟保存，刷新前显式完成本次保存，避免把未保存草稿当成回读缺陷。
    await page.evaluate(() => window.silentSaveProject())
    await expect.poll(() => graph.nodes.find(item => item.id === videoNode.id).inputs.prompt).toContain('@图片2')
    await page.reload()
    await page.locator('.react-flow__node[data-id="video-check"]').click()
    for (const name of ['图片1', '图片2']) {
      await expect(page.locator(`[data-reference-name="${name}"] img`).first()).toBeVisible()
    }
    await expect(page.locator('[data-reference-name="图片2"]')).toHaveCount(2)
    // 删除标签后的空格，确认中文邻接不会破坏保存范围。
    await input.press('End')
    await input.press('Backspace')
    await input.pressSequentially('生成视频')
    assert.equal(await input.evaluate(element => element.editor.getText()), '@图片1 @图片2 @图片2生成视频')
    await input.press('Control+z')
    await expect(input).not.toContainText('生成视频')
    await input.press('Control+y')
    await expect(input).toContainText('生成视频')
    await page.evaluate(() => window.silentSaveProject())
    await expect.poll(() => graph.nodes.find(item => item.id === videoNode.id).inputs.prompt).toContain('@图片2生成视频')
    // 切到来源节点后删除，此时目标编辑器已卸载，不能依赖编辑器内存维持身份。
    await page.locator('.react-flow__node[data-id="image-check"]').click()
    await page.keyboard.press('Delete')
    await expect(page.locator('.react-flow__node[data-id="image-check"]')).toHaveCount(0)
    await page.evaluate(() => window.silentSaveProject())
    await expect.poll(() => graph.nodes.some(item => item.id === 'image-check')).toBe(false)
    await page.reload()
    await page.locator('.react-flow__node[data-id="video-check"]').click()
    await expect(page.locator('[data-reference-name="图片1"] img')).toHaveCount(2)
    await expect(page.locator('[data-reference-name="图片2"]')).toHaveCount(0)
    await page.evaluate(() => window.silentSaveProject())
    await expect.poll(() => graph.nodes.find(item => item.id === videoNode.id).inputs.prompt).toContain('@图片1生成视频')
    const restored = graph.nodes.find(item => item.id === videoNode.id).inputs
    assert.equal(restored.media_inputs.length, 1)
    const [reference] = restored.media_inputs
    assert.equal(reference.id, 'second-image')
    assert.equal(reference.range.length, 2)
    for (const pair of reference.range) assert.equal(restored.prompt.slice(...pair), '@图片1')
    assert.ok(reference.range[0][0] < reference.range[1][0])
    await page.screenshot({ path: 'artifacts/canvas-action-bar/reference-thumbnail-restored.png' })
    // 抽屉通过真实加入会话事件取得无缩略图的两个节点，核对共用回退与实际 Chat 请求。
    await page.getByRole('button', { name: '展开 AI 对话', exact: true }).click()
    const chat = page.locator('.tc-ai-chat--expanded')
    await expect(chat).toBeVisible()
    await page.evaluate(() => {
      for (const nodeId of ['second-image', 'third-image']) window.dispatchEvent(new CustomEvent('aideaon:add-node-to-chat', { detail: { nodeId }, cancelable: true }))
    })
    const chatInput = chat.getByRole('textbox', { name: '创作需求', exact: true })
    await chat.getByRole('button', { name: /^切换对话模式/ }).click()
    await page.getByRole('menuitemradio', { name: /^视频/ }).click()
    for (const [index, name] of ['图片1', '图片2'].entries()) {
      await chatInput.press('End')
      await chatInput.pressSequentially('@')
      await expect(menu).toBeVisible()
      await expect(menu.getByRole('option').nth(index).locator('img')).toBeVisible()
      await menu.getByRole('option').nth(index).click()
      await expect(chatInput.locator(`[data-reference-name="${name}"] img`)).toBeVisible()
    }
    await chatInput.press('End')
    await chatInput.pressSequentially('@')
    await menu.getByRole('option').nth(1).click()
    await expect(chatInput.locator('[data-reference-name="图片2"]')).toHaveCount(2)
    await chatInput.pressSequentially('正文')
    await chatInput.press('Control+z')
    await expect(chatInput).not.toContainText('正文')
    await chatInput.press('Control+y')
    await expect(chatInput).toContainText('正文')
    await expect(chat.getByRole('button', { name: '发送', exact: true })).toBeEnabled()
    await chat.getByRole('button', { name: '发送', exact: true }).click()
    await expect.poll(() => chatPosts.length).toBe(1)
    assert.deepEqual(chatPosts[0].museRefs.map(ref => ref.id), ['second-image', 'third-image'])
    assert.deepEqual(chatPosts[0].museRefs.map(ref => ref.name), ['图片1', '图片2'])
    assert.equal(chatPosts[0].museRefs[1].range.length, 2)
    for (const ref of chatPosts[0].museRefs) for (const range of ref.range) assert.equal(chatPosts[0].prompt.slice(...range), `@${ref.name}`)
    assert.deepEqual(errors, [])
    assert.deepEqual(unexpected, [])
    console.log('节点重复 @、缩略图、中文邻接、删除后的身份与保存回读、编辑撤销重做，以及 AI 抽屉重复引用和 Chat 名称范围通过。')
    return
  }
  if (process.argv.includes('--prompt-preview')) {
    // 单独覆盖正文标签，不依赖历史端口展示断言；图片与 Entity 共用会话预览。
    for (const kind of ['image', 'entity']) {
      if (kind === 'entity') {
        // 第二轮仍使用空视频的输入区，只把服务端夹具的入线切换为主体。
        graph.nodes.find(item => item.id === 'video-check').connections.incoming = [{ id: 'entity-check', role: 'entity', order: 0 }]
        graph.nodes.find(item => item.id === 'image-check').connections.outgoing = []
        graph.nodes.find(item => item.id === 'entity-check').connections.outgoing.push({ id: 'video-check', role: 'entity', order: 0 })
        await page.reload()
      }
      await page.locator('.react-flow__node[data-id="video-check"]').click()
      const input = page.getByRole('textbox', { name: '节点提示词' })
      await input.fill('@')
      await page.locator('[data-chat-material-menu]').getByRole('option').first().click()
      const token = input.locator('[data-reference-name]')
      await expect(token).toHaveCount(1)
      await expect(token).not.toHaveAttribute('title')
      await token.locator('.chat-reference-token__thumbnail').hover()
      const preview = page.locator('.tc-task-node__upstream-preview img[alt="素材预览"]')
      await expect(preview).toBeVisible()
      await expect(preview).toHaveAttribute('src', base + '/logo.png?original')
      await expect.poll(() => preview.evaluate(img => img.complete && img.naturalWidth > 0)).toBe(true)
      await page.screenshot({ path: `artifacts/canvas-action-bar/prompt-preview-${kind}.png` })
      await page.mouse.move(0, 0)
      await expect(preview).toHaveCount(0)
      await token.getByRole('button', { name: /^移除引用/ }).click()
      await expect(token).toHaveCount(0)
    }
    assert.deepEqual(errors, [])
    assert.deepEqual(unexpected, [])
    console.log('图片与 Entity 正文标签原图预览、移出卸载、无原生标题及删除通过。')
    return
  }
  if (videoHover) {
    if (videoCache) await verifyVideoCache(page, savedBatches, videoRequests)
    else await verifyVideoPlayback(page, savedBatches)
    assert.deepEqual(errors, [])
    assert.deepEqual(unexpected, [])
    if (!videoCache) console.log(videoShape, '视频悬停控制、进度与音量、移出暂停、画面拖动及静态参考卡通过。')
    return
  }
  const subject = page.locator('.react-flow__node[data-id="entity-check"]')
  await expect(subject.getByText(referenceCycle ? `@${subjectNode.name}` : '主体类型')).toBeVisible()
  await expect(subject.locator('[data-handleid="out-entity"]')).toBeVisible()
  // 无入线权限的端口保留测量元素，界面隐藏且禁止连线。
  await expect(subject.locator('[data-handleid="in-entity"]')).toBeHidden()
  await expect(subject.locator('[data-handleid="in-entity"]')).toHaveAttribute('aria-hidden', 'true')
  await expect(subject.locator('[data-handleid="in-entity"]')).toHaveAttribute('aria-disabled', 'true')
  const textNode = page.locator('.react-flow__node[data-id="text-check"]')
  const image = page.locator('.react-flow__node[data-id="image-check"]')
  const video = page.locator('.react-flow__node[data-id="video-check"]')
  const audio = page.locator('.react-flow__node[data-id="audio-check"]')
  if (wheelZoom) {
    const pane = page.locator('.react-flow__pane')
    const box = await pane.boundingBox()
    assert.ok(box, '画布底面需要可见')
    const pointer = { x: box.width * 0.65, y: box.height * 0.7 }
    await page.mouse.move(box.x + pointer.x, box.y + pointer.y)
    // 从真实变换矩阵核对光标锚点，避免只检查百分比却把内容缩放到视图中心。
    const readViewport = () => page.locator('.react-flow__viewport').evaluate(element => {
      const matrix = new DOMMatrixReadOnly(getComputedStyle(element).transform)
      return { x: matrix.m41, y: matrix.m42, zoom: matrix.a }
    })
    const viewportBefore = await readViewport()
    const anchoredContent = { x: (pointer.x - viewportBefore.x) / viewportBefore.zoom,
      y: (pointer.y - viewportBefore.y) / viewportBefore.zoom }
    const before = Number((await page.locator('.canvas-toolbar-zoom').textContent()).replace('%', ''))
    await page.keyboard.down('Control')
    await page.mouse.wheel(0, -120)
    await expect.poll(async () => Number((await page.locator('.canvas-toolbar-zoom').textContent()).replace('%', ''))).toBeGreaterThan(before)
    const viewportZoomed = await readViewport()
    assert.ok(Math.abs(viewportZoomed.x + anchoredContent.x * viewportZoomed.zoom - pointer.x) < 2
      && Math.abs(viewportZoomed.y + anchoredContent.y * viewportZoomed.zoom - pointer.y) < 2, 'Ctrl 滚轮应以鼠标位置为缩放锚点')
    const enlarged = Number((await page.locator('.canvas-toolbar-zoom').textContent()).replace('%', ''))
    await page.mouse.wheel(0, 120)
    await expect.poll(async () => Number((await page.locator('.canvas-toolbar-zoom').textContent()).replace('%', ''))).toBeLessThan(enlarged)
    await page.keyboard.up('Control')
    const viewportBeforePan = await readViewport()
    await page.mouse.wheel(0, 120)
    await expect.poll(async () => (await readViewport()).y).not.toBe(viewportBeforePan.y)
    assert.equal((await readViewport()).zoom, viewportBeforePan.zoom, '普通滚轮只平移画布')
    await image.locator('.task-node-image__frame img').hover()
    const nodeZoom = (await readViewport()).zoom
    await page.keyboard.down('Control')
    await page.mouse.wheel(0, -120)
    await expect.poll(async () => (await readViewport()).zoom).toBeGreaterThan(nodeZoom)
    await page.keyboard.up('Control')
    assert.deepEqual(errors, [])
    assert.deepEqual(unexpected, [])
    console.log('Ctrl + 滚轮在画布底面和节点上以光标为锚点缩放；普通滚轮继续平移。')
    return
  }
  if (textHover) {
    await video.click()
    const card = page.locator('.tc-task-node__upstream-reference-card[aria-label="引用节点：text节点"]')
    const box = await card.boundingBox()
    assert.ok(box && Math.abs(box.width - box.height) < 1 && await card.evaluate(element => element.classList.contains('w-9.5')), '文本引用也应为正方形')
    await card.hover()
    const preview = page.locator('.tc-task-node__upstream-preview')
    await expect(preview).toContainText('第一行\n第二行')
    const theme = await preview.evaluate(element => {
      const sample = document.createElement('div')
      sample.className = 'bg-popover text-popover-foreground rounded-lg p-1'
      document.body.append(sample)
      const expected = getComputedStyle(sample)
      const actual = getComputedStyle(element)
      const colors = [actual.backgroundColor, actual.color, actual.paddingTop, actual.paddingLeft, actual.borderTopLeftRadius,
        expected.backgroundColor, expected.color, expected.paddingTop, expected.paddingLeft, expected.borderTopLeftRadius]
      sample.remove()
      return colors
    })
    assert.deepEqual(theme.slice(0, 5), theme.slice(5), '文本预览应沿用会话浮层的主题色、留白与圆角')
    await expect(preview.locator('[aria-label="文本内容预览"]')).toHaveClass(/overflow-y-auto/)
    assert.equal(await preview.evaluate(element => getComputedStyle(element.lastElementChild).display), 'none', '文本预览不显示提示箭头')
    assert.deepEqual(errors, [])
    assert.deepEqual(unexpected, [])
    console.log('文本参考方卡及会话同款浅色、换行滚动预览通过。')
    return
  }
  if (entityReference) {
    await video.click()
    const entityCard = page.locator('.tc-task-node__upstream-reference-card').filter({ hasText: '主体烟测' })
    await expect(entityCard).toContainText('Entity')
    await expect(entityCard.locator('img')).toBeVisible()
    const entityImage = await entityCard.locator('img').boundingBox()
    assert.ok(entityImage && Math.abs(entityImage.width - entityImage.height) < 1, 'Entity 主图应使用方形缩略图')
    await page.screenshot({ path: 'artifacts/canvas-action-bar/references-entity-card.png' })
    await page.getByRole('textbox', { name: '节点提示词' }).fill('@')
    const entityOption = page.locator('[data-chat-material-menu]').getByRole('option', { name: /主体烟测/ })
    await expect(entityOption).toContainText('Entity')
    await expect(entityOption.locator('img')).toBeVisible()
    await page.screenshot({ path: 'artifacts/canvas-action-bar/references-entity.png' })
    assert.deepEqual(errors, [])
    assert.deepEqual(unexpected, [])
    console.log('Entity 参考卡与 @ 候选均显示主图缩略图、名称和 Entity 标识。')
    return
  }
  if (dragHotspots) {
    for (const [node, content, handle] of [
      [image, image.locator('.task-node-image__frame img'), image.locator('.tc-task-node__header')],
      [video, video.locator('.video-content-player'), video.locator('.tc-task-node__header')],
      [audio, audio.locator('.audio-node-waveform'), audio.locator('.tc-task-node__header')],
      [textNode, textNode.locator('.tc-task-node__text-preview'), textNode.locator('.tc-task-node__header')],
      [subject, subject.locator('[data-entity-views] img'), subject.getByText('主体类型')],
    ]) {
      await expect(content).toBeVisible()
      const movedFromContent = await dragFrom(content, node)
      assert.notEqual(movedFromContent.after, movedFromContent.before, '内容区应能移动节点')
      await expect(node).toHaveClass(/selected/)
      const moved = await dragFrom(handle, node)
      assert.notEqual(moved.after, moved.before, '名称行或卡片留白应能移动节点')
    }
    const player = await dragFrom(audio.locator('.audio-node-play-control'), audio)
    assert.equal(player.after, player.before, '音频播放按钮仍须响应自身操作')
    assert.deepEqual(errors, [])
    assert.deepEqual(unexpected, [])
    console.log('图片、视频、音频、文本与 Entity 的正文和名称行均可拖动；音频播放按钮保持可操作。')
    return
  }
  // 单独检查参考入口，避免无关生成能力夹具阻断上传回归。
  async function verifyReferenceUpload() {
  const referenceUpload = page.getByRole('button', { name: '上传素材并连接当前节点' })
  await expect(referenceUpload).toBeVisible()
  const referenceBox = await referenceUpload.boundingBox()
  assert.ok(referenceBox && Math.abs(referenceBox.width - referenceBox.height) < 1)
  await expect(page.locator('.tc-task-node__upstream-reference-card')).toHaveCount(1)
  const cardBox = await page.locator('.tc-task-node__upstream-reference-card').boundingBox()
  const disconnectBox = await page.locator('.tc-task-node__upstream-reference-remove').boundingBox()
  assert.ok(cardBox && disconnectBox)
  assert.ok(Math.abs(cardBox.width - cardBox.height) < 1, '参考素材应恢复为正方形缩略图')
  assert.ok(disconnectBox.y <= cardBox.y && disconnectBox.x >= cardBox.x + cardBox.width - disconnectBox.width, '断线按钮应位于方卡右上角')
  await expect(page.locator('.tc-task-node__upstream-reference-card img[alt="图像烟测.png"]')).toBeVisible()
  // 当前参考卡为静态缩略图，双图专项直接检查上传选择器与真实引用数量。
  if (referenceCycle) {
    await expect(page.getByRole('button', { name: '上传参考素材并连接当前节点，已连接 1 个参考' })).toBeVisible()
    return
  }
  await page.locator('.tc-task-node__upstream-reference-card').hover()
  const previewCard = page.locator('[data-slot="tooltip-content"]').last()
  await expect(previewCard).toBeVisible()
  await expect(previewCard).toHaveClass(/bg-popover/)
  await expect(previewCard).toHaveClass(/rounded-lg/)
  await expect(previewCard).not.toContainText('图像烟测.png')
  const originalPreview = previewCard.locator('img[alt="素材预览"]')
  await expect(originalPreview).toBeVisible()
  await expect.poll(() => originalPreview.evaluate(image => image.naturalWidth)).toBeGreaterThan(0)
  await expect.poll(() => previewCard.evaluate(element => getComputedStyle(element).opacity)).toBe('1')
  assert.equal(await previewCard.evaluate(element => getComputedStyle(element.lastElementChild).display), 'none', '会话同款预览不应显示提示箭头')
  await page.screenshot({ path: 'artifacts/canvas-action-bar/references-hover.png' })
  const chooserPromise = page.waitForEvent('filechooser')
  await referenceUpload.click()
  const referenceChooser = await chooserPromise
  assert.equal(referenceChooser.isMultiple(), true)
  await referenceChooser.setFiles([])
  await expect(page.locator('.tc-canvas__reference-picker-bar')).toHaveCount(0)
  }
  if (referenceCycle) {
    await video.click()
    await verifyReferenceUpload()
    const pendingChooser = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: '上传素材并连接当前节点' }).click()
    const cycleChooser = await pendingChooser
    assert.equal(cycleChooser.isMultiple(), true)
    const buffer = await readFile(new URL('../public/logo.png', import.meta.url))
    await cycleChooser.setFiles([1, 2].map(index => ({ name: `reference-${index}.png`, mimeType: 'image/png', buffer })))
    try {
      await expect(page.locator('.react-flow__edge')).toHaveCount(4)
      // 镜头会移向两个新占位，先适配全图再打开目标面板，核对占位尚未进入素材列表。
      await viewportToolbar.getByRole('button', { name: '自适应画布', exact: true }).click()
      await expect(video).toBeInViewport()
      await video.click()
      await expect(page.locator('.tc-task-node__upstream-reference-card')).toHaveCount(1)
      assert.equal(graph.nodes.length, 5, '上传占位连线不能先进入保存图')
    } finally {
      releaseReferenceResults()
    }
    // 画布用节点右边界与句柄纵向中心作为连线起点，独立加号位于节点外。
    await expect.poll(() => page.evaluate(() => {
      const source = document.querySelector('.react-flow__node[data-id="reference-upload-1"]')
      const handle = source?.querySelector('.react-flow__handle.source[data-handleid="out-image"]')
      const edge = [...document.querySelectorAll('.react-flow__edge')].find(item => item.getAttribute('data-id')?.includes('reference-upload-1'))
      const path = edge?.querySelector('path.react-flow__edge-path')
      if (!handle || !path) return Infinity
      const rect = handle.getBoundingClientRect()
      const point = path.getPointAtLength(0)
      const screen = new DOMPoint(point.x, point.y).matrixTransform(path.getScreenCTM())
      return Math.hypot(screen.x - source.getBoundingClientRect().right, screen.y - (rect.y + rect.height / 2))
    })).toBeLessThan(2)
    // 等待实际 600ms 自动保存，确认新卡片与旧目标两端都已持久化。
    await expect.poll(() => graph.nodes.find(item => item.id === videoNode.id).connections.incoming.length).toBe(3)
    // 原图占第 0 个位置。逆序回执仍要按文件选择顺序编号，入线与出线引用必须一致。
    const incoming = graph.nodes.find(item => item.id === videoNode.id).connections.incoming
    for (const index of [1, 2]) {
      const uploaded = graph.nodes.find(item => item.id === `reference-upload-${index}`)
      assert.equal(uploaded.name, `reference-${index}.png`)
      assert.deepEqual(uploaded.connections.outgoing, [{ id: videoNode.id, role: 'image', order: index }])
      assert.deepEqual(incoming[index], { id: uploaded.id, role: 'image', order: index })
    }
    assert.ok(savedBatches.some(body => body.nodeList.some(card => card.nodeId === videoNode.id)))
    await page.reload()
    await video.click()
    await expect(page.locator('.tc-task-node__upstream-reference-card')).toHaveCount(3)
    await expect(page.locator('.react-flow__edge')).toHaveCount(4)
    // 收窄操作区后核对方形素材卡在容器内换行，上传入口也不能形成横向滚动。
    const referenceFrame = page.locator('.tc-task-node__toolbar-frame')
    await referenceFrame.evaluate(element => { element.style.width = '120px' })
    const wrappedCards = await page.locator('.tc-task-node__upstream-reference-card').all()
    const firstCard = await wrappedCards[0].boundingBox()
    const lastCard = await wrappedCards[2].boundingBox()
    assert.ok(firstCard && lastCard && lastCard.y > firstCard.y, '素材方卡应随操作区宽度自动换行')
    assert.equal(await page.locator('.tc-task-node__upstream-reference-strip').evaluate(element => element.scrollWidth <= element.clientWidth), true, '素材区不应出现横向滚动')
    await page.screenshot({ path: 'artifacts/canvas-action-bar/references-wrapped.png' })
    await referenceFrame.evaluate(element => { element.style.width = '' })
    await page.getByRole('group', { name: '引用节点：reference-1.png', exact: true }).hover()
    await page.getByRole('button', { name: '断开 reference-1.png 连线', exact: true }).click()
    await expect(page.locator('.tc-task-node__upstream-reference-card')).toHaveCount(2)
    await expect.poll(() => graph.nodes.find(item => item.id === 'reference-upload-1').connections.outgoing.length).toBe(0)
    await expect.poll(() => graph.nodes.find(item => item.id === videoNode.id).connections.incoming.length).toBe(2)
    assert.equal(graph.nodes.length, 7, '断线不能删除上传素材')
    await page.reload()
    await video.click()
    await expect(page.locator('.tc-task-node__upstream-reference-card')).toHaveCount(2)
    await expect(page.locator('.react-flow__edge')).toHaveCount(3)
    await expect(page.locator('.react-flow__node[data-id="reference-upload-1"]')).toBeVisible()
    // 再断开另一条上传引用，显式等待保存后刷新，确认旧原图引用仍然存在。
    await page.getByRole('group', { name: '引用节点：reference-2.png', exact: true }).hover()
    await page.getByRole('button', { name: '断开 reference-2.png 连线', exact: true }).click()
    await page.evaluate(() => window.silentSaveProject())
    assert.equal(graph.nodes.find(item => item.id === 'reference-upload-2').connections.outgoing.length, 0)
    await page.reload()
    await video.click()
    await expect(page.locator('.tc-task-node__upstream-reference-card')).toHaveCount(1)
    await expect(page.locator('.react-flow__edge')).toHaveCount(2)
    await page.screenshot({ path: 'artifacts/canvas-action-bar/reference-cycle.png' })
    assert.deepEqual(errors, [])
    assert.deepEqual(unexpected, [])
    console.log('双文件上传自动连线、自动保存刷新、逐条断线保存刷新通过；素材保留，旧引用未受影响。')
    return
  }
  if (process.argv.includes('--references')) {
    // 未配置 Entity→audio 的节点仍有操作区，但不应出现 Entity 按钮。
    await audio.click()
    await expect(page.locator('.tc-task-node__toolbar-body')).toBeVisible()
    await expect(page.locator('.tc-task-node__toolbar-body').getByRole('button', { name: '添加 Entity 并连接当前节点' })).toHaveCount(0)
    await video.click()
    const entityPicker = page.locator('.tc-task-node__toolbar-body').getByRole('button', { name: '添加 Entity 并连接当前节点' })
    await expect(entityPicker).toBeEnabled()
    await entityPicker.click()
    await expect(page.getByRole('button', { name: '关闭主体列表' })).toBeVisible()
    await page.getByRole('button', { name: '关闭主体列表' }).click()
    await verifyReferenceUpload()
    const entityBox = await entityPicker.boundingBox()
    const stripBox = await page.locator('.tc-task-node__upstream-reference-strip').boundingBox()
    const composerBox = await page.locator('.tc-task-node__composer').boundingBox()
    assert.ok(entityBox && stripBox && composerBox)
    assert.ok(stripBox.y - (entityBox.y + entityBox.height) <= 8, 'Entity 按钮与素材行之间应保持紧凑')
    assert.ok(composerBox.y - (stripBox.y + stripBox.height) <= 8, '素材行与提示词输入区之间应保持紧凑')
    const promptInput = page.getByRole('textbox', { name: '节点提示词' })
    await promptInput.fill('@')
    const mentionMenu = page.locator('[data-chat-material-menu]')
    await expect(mentionMenu).toBeVisible()
    await expect(mentionMenu).toContainText('图像烟测.png')
    await page.screenshot({ path: 'artifacts/canvas-action-bar/references-menu.png' })
    await mentionMenu.getByRole('option', { name: /图像烟测.png/ }).click()
    await expect(page.locator('[data-reference-name="图像烟测.png"]')).toHaveCount(1)
    await expect(page.locator('.node-prompt-reference-editor')).toContainText('图像烟测.png')
    await page.screenshot({ path: 'artifacts/canvas-action-bar/references-chip.png' })
    await expect(page.locator('.chat-reference-token button')).toHaveCount(0)
    // 输入标签已取消独立删除按钮，使用原子节点前的 Delete 验证正文引用删除。
    const referenceEditor = page.locator('.node-prompt-reference-editor')
    await referenceEditor.evaluate(element => {
      const instance = element.editor
      let referencePosition
      instance.state.doc.descendants((node, position) => {
        if (referencePosition === undefined && node.type.name === 'chatReference') referencePosition = position
      })
      instance.commands.setTextSelection(referencePosition)
      instance.view.focus()
    })
    await referenceEditor.press('Delete')
    await expect(page.locator('[data-reference-name="图像烟测.png"]')).toHaveCount(0)
    await page.screenshot({ path: 'artifacts/canvas-action-bar/references.png' })
    await page.reload()
    await video.click()
    await expect(page.locator('.tc-task-node__upstream-reference-card')).toHaveCount(1)
    await expect(page.locator('.react-flow__edge')).toHaveCount(2)
    assert.deepEqual(errors, [])
    assert.deepEqual(unexpected, [])
    console.log('参考上传、方形缩略图及悬停原图、@ 菜单与引用标签、刷新回读通过。')
    return
  }
  await textNode.click()
  await expect(page.locator('.canvas-node-top-toolbar')).toHaveCount(0)
  await expect(page.locator('.canvas-node-bottom-panel')).toHaveCount(0)
  const textTry = textNode.locator('[data-canvas-try-actions]')
  await expect(textTry).toBeVisible()
  // Try 展示时双击不能绕过入口；点击后整块隐藏，刷新后按内容重新判断。
  await textNode.locator('.tc-task-node__text-preview').dblclick()
  await expect(textTry).toBeVisible()
  await expect(textNode.locator('[contenteditable="true"]')).toHaveCount(0)
  await textTry.getByRole('button', { name: '自己编写内容' }).click()
  await expect(textTry).toHaveCount(0)
  await expect(page.locator('.canvas-node-bottom-panel')).toHaveCount(0)
  const textEditor = textNode.locator('[contenteditable="true"]')
  await expect(textEditor).toBeVisible()
  await textEditor.press('Escape')
  await expect(textTry).toHaveCount(0)
  await expect(page.locator('.canvas-node-bottom-panel')).toHaveCount(0)
  await textNode.locator('.tc-task-node__text-preview').dblclick()
  const savesBeforeHandwriting = savedBatches.length
  await textEditor.fill('自己编写的正文')
  await textEditor.press('ControlOrMeta+a')
  await textNode.getByRole('button', { name: '加粗', exact: true }).click()
  const handwrittenHtml = await textEditor.evaluate(element => element.editor.getHTML())
  assert.ok(handwrittenHtml.includes('<strong>自己编写的正文</strong>'))
  // 停顿超过画布原有 600ms 防抖窗口，也不能提交仍在编辑中的草稿。
  await page.waitForTimeout(1000)
  assert.equal(savedBatches.length, savesBeforeHandwriting)
  assert.equal(graph.nodes.find(item => item.id === 'text-check').inputs.prompt, '')
  assert.deepEqual(graph.nodes.find(item => item.id === 'text-check').content.results, [])
  await textNode.getByRole('button', { name: '保存', exact: true }).click()
  await expect(textEditor).toHaveCount(0)
  await expect(textNode.locator('.tc-task-node__text-preview strong')).toHaveText('自己编写的正文')
  await expect.poll(() => savedBatches.slice(savesBeforeHandwriting).some(batch => batch.nodeList.some(card =>
    card.data.nodes.some(node => node.id === 'text-check' && node.content.results.some(result =>
      result.id === node.content.selectedResultId && result.mediaType === 'text' && result.text === handwrittenHtml)),
  ))).toBe(true)
  const handwrittenResultId = graph.nodes.find(item => item.id === 'text-check').content.selectedResultId
  assert.ok(handwrittenResultId)
  assert.equal(graph.nodes.find(item => item.id === 'text-check').inputs.prompt, '')
  // 保存后立即再次编辑，仍恢复富文本；未改内容再次保存不能增加结果或重复请求。
  await textNode.locator('.tc-task-node__text-preview').dblclick()
  await expect(textEditor.locator('strong')).toHaveText('自己编写的正文')
  const savesBeforeUnchanged = savedBatches.length
  await textNode.getByRole('button', { name: '保存', exact: true }).click()
  await page.waitForTimeout(1000)
  assert.equal(savedBatches.length, savesBeforeUnchanged)
  await page.reload()
  await expect(textNode.locator('.tc-task-node__text-preview strong')).toHaveText('自己编写的正文')
  await expect(textTry).toHaveCount(0)
  await textNode.screenshot({ path: 'artifacts/canvas-action-bar/handwritten-text-restored.png' })
  // 刷新后继续编辑同一个结果，失焦提交新 HTML，不改提示词或结果身份。
  await textNode.locator('.tc-task-node__text-preview').dblclick()
  await expect(textEditor.locator('strong')).toHaveText('自己编写的正文')
  const savesBeforeHandwrittenEdit = savedBatches.length
  await textEditor.fill('再次编辑手写正文')
  await textEditor.press('ControlOrMeta+a')
  await textNode.getByRole('button', { name: '斜体', exact: true }).click()
  const handwrittenEditedHtml = await textEditor.evaluate(element => element.editor.getHTML())
  assert.ok(handwrittenEditedHtml.includes('<em>'))
  await page.waitForTimeout(1000)
  assert.equal(savedBatches.length, savesBeforeHandwrittenEdit)
  await page.getByRole('toolbar', { name: '画布视图操作', exact: true }).click({ position: { x: 2, y: 2 } })
  await expect.poll(() => graph.nodes.find(item => item.id === 'text-check').content.results[0].text).toBe(handwrittenEditedHtml)
  assert.equal(graph.nodes.find(item => item.id === 'text-check').content.selectedResultId, handwrittenResultId)
  assert.equal(graph.nodes.find(item => item.id === 'text-check').content.results.length, 1)
  assert.equal(graph.nodes.find(item => item.id === 'text-check').inputs.prompt, '')
  await page.reload()
  await expect(textNode.locator('.tc-task-node__text-preview em')).toHaveText('再次编辑手写正文')
  // 清空保留结果身份并写空 text；刷新后才恢复空态与 Try，继续回归生成入口。
  await textNode.locator('.tc-task-node__text-preview').dblclick()
  await textEditor.press('ControlOrMeta+a')
  await textEditor.press('Backspace')
  await textNode.getByRole('button', { name: '保存', exact: true }).click()
  await expect.poll(() => graph.nodes.find(item => item.id === 'text-check').content.results[0].text).toBe('')
  assert.equal(graph.nodes.find(item => item.id === 'text-check').content.selectedResultId, handwrittenResultId)
  await page.reload()
  await expect(textNode.locator('.tc-task-node__text-preview')).toHaveText('')
  await expect(textTry).toBeVisible()
  assert.equal(generationRequests.length, 0)
  assert.equal(jobQueries.length, 0)
  const textGenerate = textTry.getByRole('button', { name: '写下描述生成文本' })
  await expect(textGenerate).toBeEnabled()
  await textGenerate.click()
  await expect(textTry).toHaveCount(0)
  await expect(page.locator('.canvas-node-bottom-panel')).toBeVisible()
  await expect(page.locator('.canvas-node-bottom-panel').getByText('上游参考')).toHaveCount(0)
  await expect(page.locator('.canvas-node-bottom-panel').getByRole('button', { name: '上传素材并连接当前节点' })).toBeVisible()
  await expect(page.locator('.control-chips-run')).toBeEnabled()
  await page.getByRole('textbox', { name: '节点提示词' }).fill('生成一段产品介绍')
  await expect(page.locator('.canvas-node-bottom-panel')).toBeVisible()
  // 生成草稿仅在操作区展示，节点正文仍为空。
  await expect(textNode.locator('.tc-task-node__text-preview')).not.toContainText('生成一段产品介绍')
  await expect(page.locator('.canvas-node-top-toolbar')).toHaveCount(0)
  await audio.click()
  await expect(textTry).toHaveCount(0)
  await textNode.click()
  await expect(textTry).toHaveCount(0)
  await expect(page.locator('.canvas-node-bottom-panel')).toBeVisible()
  // 手动打开的操作区同样限制双击；切换选区不丢草稿，也不能绕过显示条件。
  for (let attempt = 0; attempt < 2; attempt++) {
    await textNode.locator('.tc-task-node__text-preview').dblclick()
    await expect(textEditor).toHaveCount(0)
    await expect(page.locator('.canvas-node-bottom-panel')).toBeVisible()
    await expect(textTry).toHaveCount(0)
    await audio.click()
    await textNode.click()
    await expect(textTry).toHaveCount(0)
    await expect(page.locator('.canvas-node-bottom-panel')).toBeVisible()
    await expect(page.getByRole('textbox', { name: '节点提示词' })).toContainText('生成一段产品介绍')
    await page.getByRole('textbox', { name: '节点提示词' }).fill('继续填写产品介绍')
    await page.getByRole('textbox', { name: '节点提示词' }).fill('生成一段产品介绍')
    await expect(page.locator('.control-chips-run')).toBeEnabled()
  }
  if (process.argv.includes('--text-try')) {
    await page.locator('.control-chips-run').click()
    await expect.poll(() => generationRequests.length).toBe(1)
    await expect.poll(() => jobQueries.length).toBe(1)
    await expect(textNode.getByRole('status')).toContainText('排队中')
    await expect(page.locator('.canvas-node-top-toolbar')).toHaveCount(0)
    releaseTextJob()
    // 查询结果完整写回并保存，节点正文显示所选生成结果。
    await expect.poll(() => graph.nodes.find(item => item.id === 'text-check')?.status.state).toBe('success')
    assert.equal(graph.nodes.find(item => item.id === 'text-check').content.results[0].text, '<h2>已生成的产品介绍</h2><p><strong>核心任务：</strong>展示富文本。</p>')
    await expect(textNode.locator('.tc-task-node__text-preview')).toContainText('已生成的产品介绍')
    await expect(textNode.locator('.tc-task-node__text-preview h2')).toHaveText('已生成的产品介绍')
    await expect(textNode.locator('.tc-task-node__text-preview strong')).toHaveText('核心任务：')
    await expect(page.locator('.canvas-node-top-toolbar')).toBeVisible()
    await expect(page.locator('.canvas-node-bottom-panel')).toHaveCount(0)
    await expect(textTry).toHaveCount(0)
    // 拖动真实右下角调整柄，检查 save 请求内最终尺寸及刷新回读。
    const sizeBeforeDrag = { ...graph.nodes.find(item => item.id === 'text-check').size }
    const savesBeforeDrag = savedBatches.length
    const resizeHandle = textNode.getByRole('button', { name: '调整文本节点大小' })
    const resizeBox = await resizeHandle.boundingBox()
    assert.ok(resizeBox)
    await page.mouse.move(resizeBox.x + resizeBox.width / 2, resizeBox.y + resizeBox.height / 2)
    await page.mouse.down()
    await page.mouse.move(resizeBox.x + resizeBox.width / 2 + 100, resizeBox.y + resizeBox.height / 2 + 60, { steps: 8 })
    await page.mouse.up()
    await expect.poll(() => savedBatches.length).toBeGreaterThan(savesBeforeDrag)
    await expect.poll(() => graph.nodes.find(item => item.id === 'text-check').size.width).toBeGreaterThan(sizeBeforeDrag.width)
    const resizedSize = { ...graph.nodes.find(item => item.id === 'text-check').size }
    assert.ok(resizedSize.height > sizeBeforeDrag.height)
    await page.reload()
    await expect(textNode.locator('.tc-task-node__text-preview')).toContainText('已生成的产品介绍')
    await expect(textNode.locator('.tc-task-node__text-preview h2')).toHaveText('已生成的产品介绍')
    assert.deepEqual(graph.nodes.find(item => item.id === 'text-check').size, resizedSize)
    await expect(page.locator('.canvas-node-bottom-panel')).toHaveCount(0)
    // 编辑中不发请求，点击工具栏保存后才将结果 HTML 提交并退出编辑。
    const savesBeforeFormat = savedBatches.length
    await textNode.locator('.tc-task-node__text-preview').dblclick()
    const formatEditor = textNode.getByRole('textbox', { name: '文本内容', exact: true })
    await formatEditor.press('ControlOrMeta+a')
    await textNode.getByRole('button', { name: '加粗', exact: true }).click()
    const formattedHtml = await formatEditor.evaluate(element => element.editor.getHTML())
    assert.ok(formattedHtml.includes('<strong>已生成的产品介绍</strong>'))
    await page.waitForTimeout(1000)
    assert.equal(savedBatches.length, savesBeforeFormat, '仅改样式也必须等失焦或显式保存')
    const saveTextButton = textNode.getByRole('button', { name: '保存', exact: true })
    await expect(saveTextButton).toBeVisible()
    const saveBox = await saveTextButton.boundingBox()
    const toolbarBox = await textNode.getByRole('group', { name: '文本格式' }).boundingBox()
    assert.ok(saveBox && toolbarBox && Math.abs(saveBox.x + saveBox.width - toolbarBox.x - toolbarBox.width) < 2
      && Math.abs(saveBox.y - toolbarBox.y) < 2, '保存按钮固定在工具栏右上角，不随格式按钮换行')
    await textNode.screenshot({ path: 'artifacts/canvas-action-bar/text-save-button.png' })
    await saveTextButton.click()
    await expect(formatEditor).toHaveCount(0)
    await expect.poll(() => savedBatches.slice(savesBeforeFormat).some(batch => batch.nodeList.some(card =>
      card.data.nodes.some(node => node.id === 'text-check' && node.content.results.some(result => result.id === 'result-text-check' && result.text === formattedHtml)),
    ))).toBe(true)
    await page.reload()
    await expect(textNode.locator('.tc-task-node__text-preview h2 strong')).toHaveText('已生成的产品介绍')
    const savesBeforeTextEdit = savedBatches.length
    await textNode.locator('.tc-task-node__text-preview').dblclick()
    await textNode.getByRole('textbox', { name: '文本内容', exact: true }).fill('手动修改生成正文')
    const editedHtml = await textNode.getByRole('textbox', { name: '文本内容', exact: true }).evaluate(element => element.editor.getHTML())
    // 修改正文期间也不发请求；点击编辑器外部后立即写入完整 HTML。
    await page.waitForTimeout(1000)
    assert.equal(savedBatches.length, savesBeforeTextEdit)
    await expect(textNode.getByRole('textbox', { name: '文本内容', exact: true })).toBeVisible()
    await page.getByRole('toolbar', { name: '画布视图操作', exact: true }).click({ position: { x: 2, y: 2 } })
    await expect.poll(() => savedBatches.slice(savesBeforeTextEdit).some(batch => batch.nodeList.some(card =>
      card.data.nodes.some(node => node.id === 'text-check' && node.content.selectedResultId === 'result-text-check'
        && node.content.results.some(result => result.id === 'result-text-check' && result.text === editedHtml)),
    ))).toBe(true)
    await expect(textNode.getByRole('textbox', { name: '文本内容', exact: true })).toHaveCount(0)
    await expect.poll(() => graph.nodes.find(item => item.id === 'text-check')?.content.results[0]?.text).toBe(editedHtml)
    await page.reload()
    await expect(textNode.locator('.tc-task-node__text-preview')).toContainText('手动修改生成正文')
    // 分别覆盖退出编辑的入口，确认修改写入 save 请求，刷新后仍显示最终正文。
    for (const exit of ['outside', 'blur', 'save', 'save-keyboard', 'ControlOrMeta+Enter', 'Escape']) {
      const nextText = `编辑保存-${exit}`
      const beforeExitSaves = savedBatches.length
      await textNode.locator('.tc-task-node__text-preview').dblclick()
      const editor = textNode.getByRole('textbox', { name: '文本内容', exact: true })
      await editor.fill(nextText)
      const nextHtml = await editor.evaluate(element => element.editor.getHTML())
      if (exit === 'outside') await page.getByRole('toolbar', { name: '画布视图操作', exact: true }).click({ position: { x: 2, y: 2 } })
      else if (exit === 'blur') await viewportToolbar.getByRole('button', { name: '放大', exact: true }).focus()
      else if (exit === 'save') await textNode.getByRole('button', { name: '保存', exact: true }).click()
      else if (exit === 'save-keyboard') {
        const saveButton = textNode.getByRole('button', { name: '保存', exact: true })
        await saveButton.focus()
        await expect(editor).toBeVisible()
        await saveButton.press('Enter')
      }
      else await editor.press(exit)
      await expect(editor).toHaveCount(0)
      await expect.poll(() => savedBatches.slice(beforeExitSaves).some(batch => batch.nodeList.some(card =>
        card.data.nodes.some(node => node.id === 'text-check' && node.content.results.some(result => result.id === 'result-text-check' && result.text === nextHtml)),
      ))).toBe(true)
      await page.reload()
      await expect(textNode.locator('.tc-task-node__text-preview')).toContainText(nextText)
      assert.equal(graph.nodes.find(item => item.id === 'text-check').inputs.prompt, '生成一段产品介绍')
    }
    // 清空结果不保留 <p></p>，刷新后不能回退到生成指令或旧正文。
    await textNode.locator('.tc-task-node__text-preview').dblclick()
    const emptyEditor = textNode.getByRole('textbox', { name: '文本内容', exact: true })
    await emptyEditor.press('ControlOrMeta+a')
    await emptyEditor.press('Backspace')
    await expect(emptyEditor).toHaveText('')
    await emptyEditor.press('Escape')
    await expect.poll(() => graph.nodes.find(item => item.id === 'text-check').content.results[0].text).toBe('')
    await page.reload()
    await expect(textNode.locator('.tc-task-node__text-preview')).toHaveText('')
    assert.equal(graph.nodes.find(item => item.id === 'text-check').inputs.prompt, '生成一段产品介绍')
    assert.equal(generationRequests.length, 1)
    assert.equal(generationRequests[0].body.capabilityKey, 'text_generate')
    assert.deepEqual(Object.keys(generationRequests[0].body.graph), ['nodes'])
    assert.equal(generationRequests[0].body.graph.nodes[0].inputs.prompt, '生成一段产品介绍')
    assert.ok(generationRequests[0].headers['idempotency-key'])
    assert.deepEqual(jobQueries, [{ flowId: 'toolbar-flow', jobIds: ['job-text-check'] }])
    assert.deepEqual(unexpected, [])
    assert.deepEqual(errors, [])
    console.log('文本 Try、单节点生成请求、Job 查询和结果回写通过。')
    return
  }
  await audio.click()
  await expect(page.locator('.canvas-node-top-toolbar')).toHaveCount(0)
  await expect(page.locator('.canvas-node-bottom-panel')).toBeVisible()
  await expect(page.locator('.canvas-node-bottom-panel').getByText('暂无可用模型')).toBeVisible()
  await expect(page.locator('.control-chips-run')).toBeDisabled()
  await page.getByRole('textbox', { name: '节点提示词' }).fill('轻柔的背景音乐')
  await expect(page.locator('.canvas-node-bottom-panel')).toBeVisible()
  await textNode.click()
  await expect(textTry).toHaveCount(0)
  await expect(page.locator('.canvas-node-bottom-panel')).toBeVisible()
  await audio.click()
  await textNode.click()
  await expect(textNode.locator('[data-canvas-try-actions]')).toHaveCount(0)
  await expect(page.locator('.canvas-node-bottom-panel')).toBeVisible()
  await image.click()
  await expect(page.locator('.canvas-node-top-toolbar')).toBeVisible()
  await expect(page.locator('.canvas-node-bottom-panel')).toHaveCount(0)
  await video.click()
  await expect(page.locator('.canvas-node-top-toolbar')).toHaveCount(0)
  await expect(page.locator('.canvas-node-bottom-panel')).toBeVisible()
  await verifyReferenceUpload()
  await expect(page.locator('.control-chips button')).toHaveCount(1)
  await expect(page.getByTitle('智能生成当前视频提示词')).toHaveCount(0)
  await subject.getByText('主体烟测', { exact: true }).click()
  await expect(page.getByRole('button', { name: '查看主体主图' })).toBeVisible()
  await expect(page.locator('.react-flow__edge')).toHaveCount(2)
  await page.keyboard.press('Control+s')
  await expect.poll(() => page.evaluate(() => localStorage.getItem('canvas-graph-v1'))).not.toBeNull()
  const localSnapshot = await page.evaluate(() => JSON.parse(localStorage.getItem('canvas-graph-v1')))
  for (const item of [subjectNode, imageNode, videoNode]) {
    assert.deepEqual(localSnapshot.nodes.find(saved => saved.id === item.id).connections, item.connections)
  }
  // 下一次模拟读取使用实际快捷键生成的图文档。
  graph = localSnapshot
  await page.reload()
  await expect(subject.getByText('主体类型')).toBeVisible()
  await textNode.click()
  await expect(page.getByRole('textbox', { name: '节点提示词' })).toHaveText('生成一段产品介绍')
  await audio.click()
  await expect(page.getByRole('textbox', { name: '节点提示词' })).toHaveText('轻柔的背景音乐')
  const expectedEdges = [JSON.stringify([subjectNode.id, imageNode.id]), JSON.stringify([imageNode.id, videoNode.id])].sort()
  await expect.poll(() => page.locator('.react-flow__edge').evaluateAll(edges => edges.map(edge => edge.getAttribute('data-id')).sort())).toEqual(expectedEdges)
  assert.deepEqual(unexpected, [], '连线回读的业务请求均在本机隔离')
  assert.deepEqual(errors, [])
  console.log('通过 Entity → 图片 → 视频的本地保存和回读，两个对端关系各显示一次。')
  if (process.argv.includes('--connections')) return
  await page.locator('.react-flow__node').nth(2).waitFor()
  await page.waitForTimeout(300)
  // 手动保存入口仍在源码中，但原生 hidden 容器不应进入操作条的无障碍树。
  assert.equal(await toolbar.locator('span[hidden] [data-slot="button"]').count(), 1)
  assert.deepEqual(await toolbar.getByRole('button').evaluateAll(buttons => buttons.map(button => button.getAttribute('aria-label'))),
    ['添加节点', '上传素材'])
  assert.deepEqual(await viewportToolbar.getByRole('button').evaluateAll(buttons => buttons.map(button => button.getAttribute('aria-label'))),
    ['缩小', '放大', '自适应画布', '显示小地图', '整理画布'])
  // Tailwind 的 shadow-none 可计算为多层透明零尺寸阴影，检查实际背景和边框避免误判。
  assert.deepEqual(await viewportToolbar.evaluate(bar => ({ background: getComputedStyle(bar).backgroundColor, border: getComputedStyle(bar).borderTopWidth })),
    { background: 'rgba(0, 0, 0, 0)', border: '0px' })
  assert.equal(await viewportToolbar.locator('svg').first().evaluate(icon => icon.getBoundingClientRect().width), 14)
  // Skill 与 Entity 均可操作，导航按钮的可访问名称需与入口保持一致。
  assert.deepEqual(await nav.getByRole('button').evaluateAll(buttons => buttons.map(button => button.getAttribute('aria-label'))), ['首页', `重命名项目：${project.name}`, 'Skill', 'Entity 主体'])
  assert.deepEqual(await archiveNav.getByRole('button').evaluateAll(buttons => buttons.map(button => button.getAttribute('aria-label'))), ['创作档案'])
  assert.equal(await archiveNav.getByRole('button', { name: '创作档案' }).textContent(), '创作档案')
  assert.equal(await archiveNav.locator('svg').first().evaluate(icon => icon.getBoundingClientRect().width), 14)
  assert.equal(await archiveNav.getByRole('button', { name: '创作档案' }).evaluate(button => getComputedStyle(button).backgroundColor), 'rgb(255, 255, 255)')
  const navigationColor = await nav.getByRole('button', { name: 'Skill' }).evaluate(button => getComputedStyle(button).color)
  assert.equal(await archiveNav.getByRole('button', { name: '创作档案' }).evaluate(button => getComputedStyle(button).color), navigationColor)
  assert.equal(await viewportToolbar.getByRole('button', { name: '放大', exact: true }).evaluate(button => getComputedStyle(button).color), navigationColor)
  assert.equal(await nav.locator('svg').first().evaluate(icon => icon.getBoundingClientRect().width), 14)
  for (const bar of [nav, archiveNav]) assert.equal(await bar.evaluate(element => getComputedStyle(element).backgroundColor), 'rgba(0, 0, 0, 0)')
  await nav.getByRole('button', { name: 'Skill', exact: true }).click()
  await page.getByRole('button', { name: '关闭 Skill 面板', exact: true }).waitFor()
  const skillButtonBounds = await nav.getByRole('button', { name: 'Skill', exact: true }).boundingBox()
  const skillPopupBounds = await page.locator('.skill-picker-popover').boundingBox()
  assert.ok(Math.abs(skillPopupBounds.x - skillButtonBounds.x) <= 2, `Skill 弹窗左边缘对齐按钮：${skillPopupBounds.x}/${skillButtonBounds.x}`)
  await nav.getByRole('button', { name: 'Skill', exact: true }).press('Escape')
  await nav.getByRole('button', { name: 'Entity 主体' }).click()
  await page.getByRole('button', { name: '关闭主体列表' }).waitFor()
  const entityButtonBounds = await nav.getByRole('button', { name: 'Entity 主体' }).boundingBox()
  const entityPopupBounds = await page.locator('[data-slot="popover-content"]').filter({ has: page.getByRole('button', { name: '关闭主体列表' }) }).boundingBox()
  assert.ok(Math.abs(entityPopupBounds.x - entityButtonBounds.x) <= 2, `Entity 弹窗左边缘对齐按钮：${entityPopupBounds.x}/${entityButtonBounds.x}`)
  await nav.getByRole('button', { name: 'Entity 主体' }).press('Escape')
  assert.equal(await page.getByRole('toolbar', { name: '项目信息' }).getByRole('button').count(), 0)
  assert.equal(await page.locator('#tc-canvas-visibility-slot').count(), 0)
  assert.equal(await page.locator('.react-flow__controls').count(), 0)
  const styles = await toolbar.getByRole('button', { name: '添加节点' }).evaluate(button => ({ height: button.getBoundingClientRect().height, radius: getComputedStyle(button).borderRadius }))
  assert.equal(await archiveNav.getByRole('button', { name: '创作档案' }).evaluate(button => button.getBoundingClientRect().height), 32)
  for (const separator of await toolbar.getByRole('separator').all()) {
    const box = await separator.boundingBox()
    assert.equal(box.width, 1)
    assert.equal(box.height, 16)
  }
  await page.mouse.move(1100, 50)
  await viewportToolbar.getByRole('button', { name: '放大', exact: true }).focus()
  assert.equal(await viewportToolbar.getByRole('button', { name: '放大', exact: true }).evaluate(button => button.matches(':focus-visible')), true)
  await viewportToolbar.getByRole('button', { name: '自适应画布' }).click()
  await page.waitForTimeout(250)
  const zoom = await page.locator('.canvas-toolbar-zoom').textContent()
  await viewportToolbar.getByRole('button', { name: '放大', exact: true }).click()
  await page.waitForFunction(previous => document.querySelector('.canvas-toolbar-zoom').textContent !== previous, zoom)
  await viewportToolbar.getByRole('button', { name: '缩小', exact: true }).click()
  await viewportToolbar.getByRole('button', { name: '显示小地图' }).click()
  await page.locator('#canvas-minimap-popover').waitFor()
  // 等待入场动画，使用实际定位进行边界断言。
  await page.waitForTimeout(250)
  let bounds = await toolbar.boundingBox()
  const map = await page.locator('#canvas-minimap-popover').boundingBox()
  assert.ok(map.y + map.height <= (await viewportToolbar.boundingBox()).y)
  await page.screenshot({ path: 'artifacts/canvas-action-bar/desktop.png' })
  await toolbar.getByRole('button', { name: '添加节点', exact: true }).click()
  await page.locator('.tc-canvas__insert-menu-title').waitFor()
  assert.equal(await page.locator('#canvas-minimap-popover').count(), 0)
  const add = await page.locator('.add-node-panel .tc-panel-card').boundingBox()
  assert.ok(add.y + add.height <= bounds.y)
  await toolbar.getByRole('button', { name: '添加节点', exact: true }).press('Escape')
  assert.equal(await page.locator('.tc-canvas__insert-menu-title').count(), 0)
  const chooser = page.waitForEvent('filechooser')
  await toolbar.getByRole('button', { name: '上传素材', exact: true }).click()
  const fileChooser = await chooser
  assert.equal(fileChooser.isMultiple(), true)
  const assetsBeforeUpload = assetReads
  await fileChooser.setFiles({ name: 'upload-failure.png', mimeType: 'image/png',
    buffer: await readFile(new URL('../public/logo.png', import.meta.url)) })
  await expect.poll(() => uploads).toBe(1)
  await expect(page.getByText('隔离上传失败', { exact: true })).toBeVisible()
  await expect(page.locator('.react-flow__node img[src^="blob:"]')).toHaveCount(0)
  assert.equal(assetReads, assetsBeforeUpload, '上传失败不查询列表猜测已上传资产')
  await page.evaluate(() => window.silentSaveProject())
  const failedUpload = graph.nodes.find(item => item.name === 'upload-failure.png')
  assert.equal(failedUpload.status.state, 'failed')
  assert.deepEqual(failedUpload.content.results, [])
  for (const label of ['创作档案']) {
    await archiveNav.getByRole('button', { name: label, exact: true }).click()
    assert.equal(await archiveNav.getByRole('button', { name: label, exact: true }).getAttribute('aria-expanded'), 'true')
    const gallery = page.locator('.canvas-side-assets')
    await gallery.locator('.asset-center-panel-card-image').waitFor()
    const firstCard = gallery.locator('.asset-center-panel-card-item').first()
    const mediaBounds = await firstCard.locator('.asset-center-panel-card-media').boundingBox()
    const shield = firstCard.getByRole('img', { name: '人脸审核通过' })
    const shieldBounds = await shield.boundingBox()
    const nameBounds = await firstCard.locator('.asset-center-panel-card-label > p [title]').boundingBox()
    assert.ok(shieldBounds.y >= mediaBounds.y + mediaBounds.height - 1
      && Math.abs(shieldBounds.x + shieldBounds.width + 4 - nameBounds.x) <= 1
      && Math.abs(shieldBounds.y + shieldBounds.height / 2 - nameBounds.y - nameBounds.height / 2) <= 1, '人脸审核盾牌位于图片区下方、名称前面并与名称居中对齐')
    assert.equal(shieldBounds.width, 18, '人脸审核图标显示为 18px')
    assert.equal(await shield.evaluate(element => getComputedStyle(element).backgroundColor), 'rgba(0, 0, 0, 0)', '人脸审核图标不带半透明底框')
    await shield.click()
    assert.equal(await firstCard.getByRole('button', { name: '选择创作档案' }).getAttribute('aria-pressed'), 'false', '点击人脸审核盾牌不选择卡片')
    await page.mouse.move(0, 0)
    await shield.hover()
    await expect(page.locator('[data-slot="tooltip-content"]')).toContainText('人脸审核通过')
    const cardInfo = gallery.locator('.asset-center-panel-card-label').first()
    assert.equal(await cardInfo.locator('p').first().textContent(), '--', '缺少素材名称时显示占位')
    assert.deepEqual(await cardInfo.evaluate(element => {
      const style = getComputedStyle(element)
      return [style.display, style.paddingTop]
    }), ['flex', '4px'], '画布卡片名称与菜单同排并保持紧凑内边距')
    assert.ok(!(await gallery.locator('.asset-center-panel-card-label').allTextContents()).some(text => /时长|1\.0 KB/.test(text)), '画布卡片隐藏时长和文件大小')
    assert.ok(!(await gallery.locator('.asset-center-panel-card-label').allTextContents()).some(text => /\d{2}-\d{2} \d{2}:\d{2}/.test(text)), '画布卡片不展示生成时间')
    await gallery.getByRole('button', { name: '创作档案时间' }).press('Enter')
    await page.getByRole('menuitemradio', { name: '全部时间', exact: true }).press('Escape')
    assert.equal(await gallery.isVisible(), true, '关闭时间下拉时保留画布浮层')
    for (const [label, dates] of [
      ['今天', { startTime: '2026-11-13', endTime: '2026-11-13' }],
      ['近三天', { startTime: '2026-11-11', endTime: '2026-11-13' }],
      ['更早', { endTime: '2026-11-10' }], ['全部时间', {}],
    ]) {
      await gallery.getByRole('button', { name: '创作档案时间' }).click()
      await page.getByRole('menuitemradio', { name: label, exact: true }).click()
      await expect.poll(() => archiveRequests.at(-1)).toEqual({ size: 18, sortOrder: 'desc', ...dates })
      if (label === '更早') await gallery.getByText('暂无创作档案', { exact: true }).waitFor()
    }
    // 键盘选择排序后菜单关闭，浮层保持打开；媒体切换沿用升序。
    const sortFilter = gallery.getByRole('button', { name: '创作档案排序' })
    await expect(sortFilter).toHaveText('最近生成')
    await sortFilter.focus()
    await sortFilter.press('Enter')
    await expect(page.getByRole('menuitemradio', { name: '最近生成', exact: true })).toHaveAttribute('aria-checked', 'true')
    await page.getByRole('menuitemradio', { name: '最早生成', exact: true }).focus()
    await page.keyboard.press('Enter')
    await expect.poll(() => archiveRequests.at(-1)).toEqual({ size: 18, sortOrder: 'asc' })
    await expect(page.getByRole('menu', { name: '创作档案排序' })).toBeHidden()
    await expect(sortFilter).toBeFocused()
    await sortFilter.press('Enter')
    await page.getByRole('menuitemradio', { name: '最早生成', exact: true }).press('Escape')
    await expect(gallery).toBeVisible()
    await gallery.getByRole('button', { name: '音频', exact: true }).click()
    await gallery.locator('audio[controls]').waitFor()
    assert.deepEqual(archiveRequests.at(-1), { size: 18, sortOrder: 'asc', fileType: ['AUDIO'] })
    // 选中后批量添加可用；取消删除应保留档案浮层和选区。
    await expect(gallery.locator('.asset-center-panel-card-add')).toHaveCount(0)
    const nodeCount = await page.locator('.react-flow__node').count()
    await gallery.getByRole('button', { name: '选择创作档案' }).click()
    await expect(gallery.getByRole('button', { name: '添加到画布', exact: true })).toBeEnabled()
    await expect(gallery.getByText('已选择 1 项', { exact: true })).toBeVisible()
    await expect(page.locator('.react-flow__node')).toHaveCount(nodeCount)
    await gallery.getByRole('button', { name: '删除已选创作档案' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: '取消', exact: true }).press('Escape')
    await expect(page.getByRole('alertdialog')).toBeHidden()
    await expect(gallery).toBeVisible()
    await gallery.getByRole('button', { name: '删除已选创作档案' }).click()
    await page.getByRole('alertdialog').getByRole('button', { name: '删除', exact: true }).click()
    await expect(gallery.getByText('暂无创作档案', { exact: true })).toBeVisible()
    assert.deepEqual(hideRequests, [{ assetIdList: ['archive-AUDIO'] }])
    await archiveNav.getByRole('button', { name: label, exact: true }).press('Escape')
    assert.equal(await archiveNav.getByRole('button', { name: label, exact: true }).getAttribute('aria-expanded'), 'false')
  }
  await viewportToolbar.getByRole('button', { name: '整理画布' }).click()
  // 手动刷新入口已删除；通过浏览器重载验证已保存画布仍能从服务端恢复。
  assert.equal(await toolbar.getByRole('button', { name: '刷新画布', exact: true }).count(), 0)
  assert.equal(await page.getByText('确认刷新画布？', { exact: true }).count(), 0)
  const savedNodeId = graph.nodes[0].id
  const previousReads = reads
  await page.reload()
  await toolbar.waitFor()
  await page.locator('.react-flow__node').nth(2).waitFor()
  assert.ok(reads > previousReads)
  await expect(page.locator(`.react-flow__node[data-id="${savedNodeId}"]`)).toHaveCount(1)
  await expect(page.locator('.react-flow__edge')).toHaveCount(2)
  expandArchive = true
  for (const width of [768, 390, 320]) {
    await page.setViewportSize({ width, height: 844 })
    // 窄屏聊天悬浮按钮可能覆盖左侧工具栏，用键盘激活来验证操作条自身行为。
    await toolbar.getByRole('button', { name: '添加节点', exact: true }).focus()
    await toolbar.getByRole('button', { name: '添加节点', exact: true }).press('Enter')
    await page.waitForTimeout(100)
    bounds = await toolbar.boundingBox()
    assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= width)
    const leftNavBounds = await nav.boundingBox()
    const rightNavBounds = await archiveNav.boundingBox()
    assert.ok(leftNavBounds.x + leftNavBounds.width + 8 <= rightNavBounds.x, '顶部导航保持分列')
    const entityBounds = await nav.getByRole('button', { name: 'Entity 主体' }).boundingBox()
    assert.ok(entityBounds.x + entityBounds.width + 4 <= rightNavBounds.x, `Entity 入口完整显示：${JSON.stringify({ width, entityBounds, rightNavBounds })}`)
    const viewBounds = await viewportToolbar.boundingBox()
    assert.ok(viewBounds.x >= 0 && viewBounds.x + viewBounds.width <= width)
    assert.ok(bounds.x + bounds.width <= viewBounds.x || bounds.y + bounds.height <= viewBounds.y, `两组操作条不重叠：${JSON.stringify({ width, bounds, viewBounds })}`)
    const menu = await page.locator('.add-node-panel .tc-panel-card').boundingBox()
    assert.ok(menu.y + menu.height <= bounds.y)
    await toolbar.getByRole('button', { name: '添加节点', exact: true }).press('Enter')
    if (width <= 390) {
      for (const [label, selector] of [['Skill', '.skill-picker-popover'], ['Entity 主体', '[data-slot="popover-content"]']]) {
        await nav.getByRole('button', { name: label, exact: true }).click()
        const popup = page.locator(`${selector}:visible`)
        const popupBounds = await popup.boundingBox()
        assert.ok(popupBounds.x >= 0 && popupBounds.x + popupBounds.width <= width, `${label} 弹窗留在窄屏内`)
        await nav.getByRole('button', { name: label, exact: true }).press('Escape')
      }
    }
    await viewportToolbar.getByRole('button', { name: '显示小地图' }).click()
    await page.waitForTimeout(250)
    const mini = await page.locator('#canvas-minimap-popover').boundingBox()
    assert.ok(mini.x >= 0 && mini.x + mini.width <= width)
    await page.screenshot({ path: `artifacts/canvas-action-bar/${width}.png` })
    await viewportToolbar.getByRole('button', { name: '显示小地图' }).press('Escape')
    await archiveNav.getByRole('button', { name: '创作档案', exact: true }).click()
    const timeFilter = page.getByRole('button', { name: '创作档案时间' })
    await timeFilter.waitFor()
    const archiveLayout = await page.locator('.canvas-side-assets .asset-center-panel-grid').evaluate(grid => {
      const media = grid.querySelector('.asset-center-panel-card-media').getBoundingClientRect()
      const label = grid.querySelector('.asset-center-panel-card-label').getBoundingClientRect()
      return { columns: getComputedStyle(grid).gridTemplateColumns.split(/\s+/).length,
        aspect: media.width / media.height, labelHeight: label.height, dividerGap: label.top - media.bottom }
    })
    assert.equal(archiveLayout.columns, 2, '画布浮层保留两列')
    assert.ok(Math.abs(archiveLayout.aspect - 5 / 4) < 0.01, '画布档案图片区按 5:4 展示')
    assert.ok(Math.abs(archiveLayout.labelHeight - 36) <= 1 && Math.abs(archiveLayout.dividerGap) <= 1, '图片与单行文案直接相接，卡片高度由两部分组成')
    const sortFilter = page.getByRole('button', { name: '创作档案排序' })
    await expect(sortFilter).toHaveText('最近生成')
    const sortBounds = await sortFilter.boundingBox()
    assert.ok(sortBounds.x >= 0 && sortBounds.x + sortBounds.width <= width, '浮层排序筛选保持在视口内')
    const timeBounds = await timeFilter.boundingBox()
    assert.ok(timeBounds.x >= 0 && timeBounds.x + timeBounds.width <= width, '浮层时间筛选保持在视口内')
    await page.locator('.canvas-side-assets').getByRole('button', { name: '选择创作档案' }).first().click()
    const selectionBar = page.locator('.canvas-side-assets [data-slot="action-bar"]')
    await expect(selectionBar.getByRole('button', { name: '添加到画布', exact: true })).toBeEnabled()
    const panelBounds = await page.locator('.canvas-side-assets').boundingBox()
    const footerBounds = await selectionBar.locator('..').boundingBox()
    assert.ok(Math.abs(footerBounds.x - panelBounds.x) <= 1 && Math.abs(footerBounds.width - panelBounds.width) <= 1, '创作档案底栏与浮层等宽')
    const leftActions = await selectionBar.locator(':scope > div').first().boundingBox()
    const rightActions = await selectionBar.locator(':scope > div').last().boundingBox()
    assert.ok(Math.abs(leftActions.x - footerBounds.x - 16) <= 2 && Math.abs(rightActions.x + rightActions.width - footerBounds.x - footerBounds.width + 16) <= 2, '创作档案选择区靠左、操作按钮靠右')
    if (width === 768) assert.ok(Math.abs(footerBounds.height - 57) <= 1, '创作档案单行底栏与 Skill 底栏同高')
    assert.equal(await selectionBar.locator('..').evaluate(element => getComputedStyle(element).borderBottomLeftRadius), '10px', '创作档案底部圆角与浮层一致')
    // 底栏占据列表下方的布局空间；滚动到底后分页按钮仍可完整看到并点击。
    const list = page.locator('.canvas-side-assets .asset-center-panel-grid-container')
    await list.evaluate(element => { element.scrollTop = element.scrollHeight })
    const loadMore = page.locator('.canvas-side-assets').getByRole('button', { name: '加载更多', exact: true })
    const loadBounds = await loadMore.boundingBox()
    assert.ok(loadBounds.y + loadBounds.height <= footerBounds.y, '加载更多不被底栏遮挡')
    assert.notEqual(await selectionBar.locator('..').evaluate(element => getComputedStyle(element).backgroundColor), 'rgba(0, 0, 0, 0)', '底栏使用不透明背景')
    await loadMore.click()
    assert.equal(archiveRequests.at(-1).offset, 'archive-next')
    await expect(page.locator('.canvas-side-assets').getByText('已选择 1 项', { exact: true })).toBeVisible()
    await list.evaluate(element => { element.scrollTop = element.scrollHeight })
    const endBounds = await page.locator('.canvas-side-assets').getByText('没有更多数据', { exact: true }).boundingBox()
    assert.ok(endBounds.y + endBounds.height <= footerBounds.y, '末页提示不被底栏遮挡')
    await page.screenshot({ path: `artifacts/canvas-action-bar/archive-${width}.png` })
    await timeFilter.click()
    const selectedTime = page.getByRole('menuitemradio', { name: '全部时间', exact: true })
    assert.equal(await selectedTime.getAttribute('aria-checked'), 'true', '菜单标记当前时间')
    // 入场动画会临时缩放弹层，结束后再测量最终布局宽度。
    await page.getByRole('menu').evaluate(async menu => { await Promise.allSettled(menu.getAnimations().map(animation => animation.finished)) })
    const menuBounds = await page.getByRole('menu').boundingBox()
    assert.ok(Math.abs(menuBounds.width - timeBounds.width) < 1, '浮层时间菜单与触发按钮等宽：' + menuBounds.width + '/' + timeBounds.width)
    await page.screenshot({ path: `artifacts/canvas-action-bar/archive-menu-${width}.png`, animations: 'disabled' })
    await selectedTime.press('Escape')
    await page.getByRole('button', { name: '关闭创作档案', exact: true }).click()
  }
  const appearance = () => toolbar.evaluate(bar => ({ background: getComputedStyle(bar).backgroundColor, color: getComputedStyle(bar).color }))
  const light = await appearance()
  await page.emulateMedia({ colorScheme: 'dark' })
  assert.deepEqual(await appearance(), light)
  // 展开聊天后顶部保留导航高度，左侧首页和项目入口仍可操作。
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.getByRole('button', { name: '展开 AI 对话' }).click()
  const chatBounds = await page.locator('.tc-ai-chat--expanded').boundingBox()
  const navBounds = await nav.boundingBox()
  assert.ok(chatBounds.y >= navBounds.y + navBounds.height, 'AI 对话抽屉应在顶部导航下方')
  const headerMetrics = await page.locator('.tc-ai-chat--expanded [data-slot="sheet-header"]').evaluate(header => {
    const title = header.querySelector('[data-slot="sheet-title"]')
    const icon = title.querySelector('svg')
    const close = header.closest('[data-slot="sheet-content"]').querySelector('[data-slot="sheet-close"]')
    const center = element => { const box = element.getBoundingClientRect(); return box.y + box.height / 2 }
    return { height: header.getBoundingClientRect().height, fontSize: getComputedStyle(title).fontSize,
      iconSize: icon.getBoundingClientRect().height, titleOffset: Math.abs(center(title) - center(header)),
      iconOffset: Math.abs(center(icon) - center(header)), closeOffset: Math.abs(center(close) - center(header)) }
  })
  assert.equal(headerMetrics.fontSize, '14px')
  assert.equal(headerMetrics.iconSize, 14)
  assert.ok(headerMetrics.height <= 38 && headerMetrics.titleOffset <= 2 && headerMetrics.iconOffset <= 2 && headerMetrics.closeOffset <= 3, `AI 对话标题栏垂直居中：${JSON.stringify(headerMetrics)}`)
  assert.deepEqual(await page.locator('.tc-ai-chat--expanded').evaluate(element => {
    const style = getComputedStyle(element)
    return { radius: style.borderTopRightRadius, border: style.borderTopWidth }
  }), { radius: '12px', border: '1px' })
  await expect(nav.getByRole('button', { name: '首页' })).toBeVisible()
  assert.deepEqual(taskStreamRequests, [], '进入、刷新和操作画布均不订阅已删除的任务流')
  assert.deepEqual(unexpected, [], '所有业务请求均应由隔离夹具覆盖')
  assert.deepEqual(errors, [])
  console.log('通过画布与主体操作条、主体连接方向、上传失败、响应式布局及创作档案交互检查。')
}

const browser = await chromium.launch({ headless: true, channel: 'msedge' })
try { await verifyCanvasToolbar(browser) } finally { await browser.close() }
