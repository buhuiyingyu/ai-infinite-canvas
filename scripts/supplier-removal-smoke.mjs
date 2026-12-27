// 在生产预览中检查退役接口零请求、模型选择、图片任务轮询及保存，全程使用隔离接口。
import assert from 'node:assert/strict'
import { chromium } from '@playwright/test'
import { installAuthSmokeFixture } from './auth-smoke-fixture.mjs'

const base = (process.env.WEB_BASE || 'http://127.0.0.1:8898/design').replace(/\/$/, '')
const origin = new URL(base).origin
const model = { id: 'image-smoke', name: '测试图片模型', description: '', tag: '', node_type: 'image',
  capabilities: { text_to_image: { name: '文生图', materials: {}, params: [{ key: 'resolution', name: '分辨率', options: [{ name: '1K', value: '1K' }, { name: '2K', value: '2K' }], default: '1K' }] } } }
const textModel = { ...model, id: 'text-smoke', name: '测试文本模型', node_type: 'text', capabilities: {} }
const config = { version: 'test', generated_at: '', node_types: [{
  id: 'image', name: '图片', description: '', icon: '', default_model: model, default_capability: 'text_to_image',
  model_list: [model.id], slots: { try: [], toolbar: [{ action: 'run', label: '生成测试图' }, { action: 'image_edit', label: '编辑测试图' }] },
}], capabilities: [{ id: 'text_to_image', name: '文生图', node_type: 'image', selector: 'manual',
  default_model: model, model_list: [model.id], materials: {} }],
selection_slots: { nodes: [], groups: [], single_group: [] }, connection_rules: [], actions: [
  { id: 'run', name: '执行', label: '生成测试图', scope: 'node', placement: 'action', type: 'action' },
  { id: 'image_edit', name: '图片编辑', label: '编辑测试图', scope: 'node', placement: 'action', type: 'action' },
] }
const node = { id: 'image-node', nodeType: 'task', kind: 'image', name: '测试图片', groupId: null,
  position: { x: 100, y: 100 }, size: { width: 320, height: 260 },
  status: { state: 'idle', progress: 0, runId: null, error: null },
  ports: [{ id: 'in-image', direction: 'input', dataType: 'image' }, { id: 'out-image', direction: 'output', dataType: 'image' }],
  connections: { incoming: [], outgoing: [] },
  inputs: { prompt: '生成测试图片', imageModel: model.id, sampleCount: 1,
    model: { id: model.id, version: '' }, parameters: { resolution: '1K' }, modelParameters: { resolution: '1K' },
    canvasModelSelection: { modelId: model.id, capabilityKey: 'text_to_image', parameterValues: { resolution: '1K' } } },
  content: { selectedResultId: null, results: [] }, ui: { editor: [], action: [{ id: 'run', label: '生成测试图', dividerBefore: false }] } }
const graph = { format: 'canvas-graph', version: 1, graphId: 'supplier-flow', revision: 0, name: '清理验证',
  maxGroupDepth: 1, viewport: { x: 0, y: 0, zoom: 1 }, creationOptions: [], canvasActions: [], nodes: [node] }
const flow = { id: graph.graphId, name: graph.name, ownerType: 'project', ownerId: 'supplier-project',
  data: graph, createdAt: '2026-11-12T00:00:00Z', updatedAt: '2026-11-12T00:00:00Z' }
const otherFlowId = 'supplier-flow-other'
// 按 AC projectData/version 协议返回指定画布；保存仍使用既有图写接口。
const snapshot = (flowId) => ({ flowId, projectData: { id: flow.ownerId, name: '验证项目', version: 4 },
  name: flow.name, version: 0, createdAt: flow.createdAt, updatedAt: flow.updatedAt,
  flowList: [flow.id, otherFlowId].map(id => ({ flowId: id, name: flow.name, version: 0 })),
  sessionList: [{ sessionId: 'supplier-session', name: '测试会话', version: 0 }], viewport: flow.data.viewport,
  nodeList: flow.data.nodes.map(data => ({ nodeKey: data.id, flowId, name: data.name, version: 0, data })) })
const templates = Object.fromEntries(['text', 'image', 'video', 'audio', 'group'].map(kind => [kind, {
  ...graph, nodes: [{ ...node, id: '', kind, nodeType: kind === 'group' ? 'group' : 'task',
    inputs: { prompt: '', model: { id: '', version: '' }, parameters: {} },
    connections: { incoming: [], outgoing: [] }, content: { selectedResultId: '', results: [] } }],
}]))
const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240"><rect width="320" height="240" fill="#4689a1"/></svg>'
const retired = [], unexpected = [], errors = [], requests = [], submissions = [], saves = []
let resultQueries = 0
const browser = await chromium.launch({ channel: 'msedge', headless: true })
let page
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 960 } })
  page = await context.newPage()
  page.on('pageerror', error => errors.push(error.message))
  page.setDefaultTimeout(15000)
  await installAuthSmokeFixture(page)
  await page.addInitScript(() => {
    localStorage.setItem('supplier-smoke-unrelated', 'keep')
  })
  await context.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname
    requests.push(path)
    if (url.origin !== origin) return route.fulfill({ contentType: 'image/svg+xml', body: svg })
    if (/^\/api\/(model-catalog|model-config)(\/|$)/.test(path)) {
      retired.push(path)
      return route.fulfill({ status: 410, json: { message: '旧接口已退役' } })
    }
    if (path === '/imagestudio/imgapi/v1/canvas/config') return route.fulfill({ json: { code: 200, message: '', data: config } })
    if (path === '/imagestudio/imgapi/v1/canvas/config/models') return route.fulfill({ json: { code: 200, message: '', data: { version: 'test', generated_at: '', models: [model, textModel] } } })
    if (path === '/imagestudio/imgapi/v1/canvas/config/node-templates') return route.fulfill({ json: { code: 200, message: '', data: { templates } } })
    if (path === '/agent-api/v1/agent/canvas/memory/context') return route.fulfill({ json: { code: 200, data: { items: [], nextCursor: null, hasMore: false, total: null, activeRun: null } } })
    if (path === '/api/public/tasks') {
      const payload = request.postDataJSON()
      submissions.push(payload)
      return route.fulfill({ json: { result: { id: 'smoke-task', kind: 'text_to_image', status: 'queued', assets: [], raw: {} } } })
    }
    // 先返回真实进度再完成，验证没有任务 SSE 时仍通过结果查询落图。
    if (path === '/api/public/tasks/result') {
      assert.equal(request.method(), 'POST')
      assert.equal(request.postDataJSON().taskId, 'smoke-task')
      resultQueries++
      if (resultQueries === 1) return route.fulfill({ json: { result: {
        id: 'smoke-task', kind: 'text_to_image', status: 'running', assets: [], raw: { progress: 35 },
      } } })
      return route.fulfill({ json: { result: { id: 'smoke-task', kind: 'text_to_image', status: 'succeeded',
        assets: [{ type: 'image', url: `${origin}/smoke-image.svg`, assetId: 'smoke-asset' }], raw: {} } } })
    }
    if (path === '/smoke-image.svg') return route.fulfill({ contentType: 'image/svg+xml', body: svg })
    if (path === `/api/flows/${flow.id}`) return route.fulfill({ json: flow })
    if (path === '/api/flows' && request.method() === 'POST') {
      const body = request.postDataJSON()
      saves.push(body)
      flow.data = body.data
      return route.fulfill({ json: flow })
    }
    if (path === '/asset/v1/page') return route.fulfill({ json: { code: 200, message: '请求成功', data: { items: [], nextOffset: null } } })
    if (path === '/api/flows') return route.fulfill({ json: [flow] })
    if (path === '/asset/v1/projects/page') return route.fulfill({ json: { code: 200, message: '请求成功', data: { items: [{ version: 4, id: 'supplier-project', name: '验证项目', createdAt: flow.createdAt, updatedAt: flow.updatedAt }], nextCursor: null } } })
    if (path === '/asset/v1/projects/supplier-project') return route.fulfill({ json: { code: 200, data: {
      id: flow.ownerId, name: '验证项目', version: 0, createdAt: flow.createdAt, updatedAt: flow.updatedAt, coverView: null,
      flows: { items: [flow.id, otherFlowId].map(flowId => ({ flowId, projectId: flow.ownerId, name: flow.name,
        version: 0, createdAt: flow.createdAt, updatedAt: flow.updatedAt,
        sessions: { items: [{ sessionId: 'supplier-session', name: '测试会话', version: 0, createdAt: flow.createdAt, updatedAt: flow.updatedAt }] },
      })) },
    } } })
    if ([flow.id, otherFlowId].some(id => path === `/asset/v1/flows/${id}`)) {
      return route.fulfill({ json: { code: 200, data: snapshot(path.split('/').at(-1)) } })
    }
    if (path.startsWith('/design/')) return route.continue()
    unexpected.push(path)
    return route.fulfill({ status: 404, json: { message: `未定义测试接口：${path}` } })
  })
  const url = `${base}/studio?projectId=supplier-project&flowId=${flow.id}&sessionId=supplier-session`
  await page.goto(url)
  const imageNode = page.locator('.react-flow__node[data-id="image-node"]')
  await imageNode.waitFor()
  await imageNode.click({ position: { x: 12, y: 12 } })
  await page.getByRole('button', { name: '选择模型，当前测试图片模型', exact: true }).first().waitFor()
  await page.getByRole('button', { name: '生成测试图', exact: true }).click()
  await page.waitForFunction(() => document.querySelector('.react-flow__node[data-id="image-node"] img[src$="smoke-image.svg"]'))
  assert.equal(submissions.length, 1, '一次生成只提交一次任务')
  assert.equal(resultQueries, 2, '排队任务通过运行中和成功两次结果查询完成')
  assert.ok(!/"(?:vendor|vendorCandidates|provider|apiKey)"/.test(JSON.stringify(submissions)), '任务不携带供应商配置')
  assert.ok(JSON.stringify(submissions[0]).includes(model.id), '任务使用公共目录模型 ID')
  await page.waitForFunction(() => typeof window.silentSaveProject === 'function')
  await page.evaluate(() => window.silentSaveProject())
  assert.ok(saves.length > 0, '生成结果应保存到原画布')
  const saved = saves.at(-1).data.nodes.find(item => item.id === 'image-node')
  assert.equal(saved.inputs.imageModel, model.id)
  assert.equal(saved.status.state, 'success')
  assert.equal(saved.content.results[0].url, `${origin}/smoke-image.svg`)
  await page.reload()
  await imageNode.waitFor()
  await page.goto(url.replace(`flowId=${flow.id}`, `flowId=${otherFlowId}`))
  await imageNode.waitFor()
  assert.ok(requests.includes(`/asset/v1/flows/${otherFlowId}`), '切换画布读取另一份快照')
  assert.equal(submissions.length, 1, '刷新及切换画布不重复提交已完成任务')
  const storage = await page.evaluate(() => ({ unrelated: localStorage.getItem('supplier-smoke-unrelated'), token: localStorage.getItem('access_token') }))
  assert.deepEqual(storage, { unrelated: 'keep', token: 'smoke-token' })
  await page.setViewportSize({ width: 390, height: 844 })
  assert.equal(await page.locator('[class*="tc-model-config-modal"]').count(), 0)
  assert.deepEqual(retired, [], '进入、生成和刷新都不能调用旧模型接口')
  assert.deepEqual(unexpected, [], '所有业务请求均应由隔离夹具覆盖')
  assert.deepEqual(errors, [], '生产画布没有页面异常')
  assert.ok(!requests.includes('/api/tasks/stream'), '进入、生成、刷新及切换画布均不订阅已删除的任务流')
  console.log('模型接口冒烟通过：生产画布、公共模型、单次提交与结果轮询、保存、刷新和切换画布、身份保留、390px、旧模型及任务流零请求。')
} catch (error) {
  console.error(JSON.stringify({ errors, unexpected, retired, requests, body: await page?.locator('body').innerText().catch(() => '') }, null, 2))
  throw error
} finally { await browser.close() }
