import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from '@playwright/test'
import { installAuthSmokeFixture } from './auth-smoke-fixture.mjs'

// 使用生产预览；所有测试接口在独立浏览器上下文中拦截。
const base = process.env.WEB_BASE || 'http://127.0.0.1:8896/design'
await mkdir('artifacts/node-shell', { recursive: true })
const project = { id: 'toolbar-check', name: '操作条验证项目', createdAt: '2026-10-14T00:00:00Z', updatedAt: '2026-10-14T00:00:00Z' }
// 为隔离接口构造无图标按钮对象，文案由夹具模拟后端下发。
const serverAction = (id, label) => ({ id, label, dividerBefore: false })
// 为四类节点提供相同的接口动作，以比较顶部容器的样式。
const node = (id, kind, x) => ({
  id, nodeType: 'task', kind, name: `${kind}节点`, groupId: null,
  position: { x, y: 100 }, size: { width: 240, height: 180 },
  status: { state: 'idle', progress: 0, runId: null, error: null },
  ports: [], connections: { incoming: [], outgoing: [] }, inputs: {},
  content: { selectedResultId: null, results: [] },
  ui: { editor: [], action: [serverAction('download', '下载')] },
})
let graph = { format: 'canvas-graph', version: 1, graphId: 'toolbar-flow', revision: 0, name: project.name, maxGroupDepth: 1,
  viewport: { x: 0, y: 0, zoom: 1 }, creationOptions: [], canvasActions: [],
  nodes: [node('text-check', 'text', 80), node('image-check', 'image', 600), node('video-check', 'video', 960), node('audio-check', 'audio', 1320)] }
const flow = () => ({ id: 'toolbar-flow', name: project.name, projectId: project.id, ownerType: 'project', ownerId: project.id, createdAt: project.createdAt, updatedAt: project.updatedAt, data: graph })
const browser = await chromium.launch({ headless: true, channel: 'msedge' })
try {
  const page = await browser.newPage({ viewport: { width: 1780, height: 1100 }, colorScheme: 'dark' })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.route('**/*', async route => {
    const url = new URL(route.request().url())
    if (url.origin !== new URL(base).origin) return route.abort()
    if (url.pathname === '/asset/v1/projects/page') return route.fulfill({ json: { code: 200, message: '请求成功', data: { items: [project], nextCursor: null } } })
    if (!url.pathname.startsWith('/api/')) return route.continue()
    if (url.pathname === '/api/flows/toolbar-flow') return route.fulfill({ json: flow() })
    if (url.pathname === '/api/flows' && route.request().method() === 'POST') return route.fulfill({ json: flow() })
    if (url.pathname === '/api/flows') return route.fulfill({ json: [flow()] })
    return route.fulfill({ json: [] })
  })
  await installAuthSmokeFixture(page)
  await page.goto(`${base}/studio?projectId=${project.id}&flowId=toolbar-flow&ownerType=project&ownerId=${project.id}`)

  const shell = id => page.locator(`.react-flow__node[data-id="${id}"] .canvas-node-shell`)
  const outer = id => page.locator(`.react-flow__node[data-id="${id}"]`)
  const appearance = locator => locator.evaluate(el => {
    const css = getComputedStyle(el)
    return { background: css.backgroundColor, border: css.borderColor, width: css.borderTopWidth, radius: css.borderRadius, shadow: css.boxShadow, padding: css.padding }
  })
  await shell('audio-check').waitFor()
  for (const item of graph.nodes) {
    const css = await appearance(shell(item.id))
    assert.equal(css.background, 'rgb(255, 255, 255)')
    assert.equal(css.border, 'rgb(228, 228, 231)')
    assert.equal(css.width, '2px')
    assert.equal(css.padding, item.kind === 'text' ? '16px' : '4px')
    if (item.kind === 'text') assert.equal(await shell(item.id).locator('[data-slot="card"]').count(), 0)
  }
  const topStyles = [], bottomStyles = []
  for (const item of graph.nodes) {
    await outer(item.id).click({ position: { x: 10, y: 10 }, force: true })
    await page.waitForTimeout(200)
    assert.equal((await appearance(shell(item.id))).border, 'rgb(73, 83, 248)', item.id + ' ' + await shell(item.id).getAttribute('data-selected'))
    if (item.kind === 'audio') {
      assert.deepEqual(await outer(item.id).locator('.tc-task-node').evaluate(element => ({ width: element.style.width, height: element.style.height })), { width: '460px', height: '360px' })
      assert.equal(await outer(item.id).locator('.react-flow__resize-control').count(), 0)
    }
    const top = page.locator('.canvas-node-top-toolbar:visible').first()
    if (await top.count()) topStyles.push(await appearance(top))
    const bottom = page.locator('.canvas-node-bottom-panel:visible').first()
    if (item.kind === 'audio') assert.equal(await bottom.count(), 0)
    if (await bottom.count()) bottomStyles.push(await appearance(bottom))
  }
  assert.ok(topStyles.length >= 3)
  assert.equal(bottomStyles.length, 2)
  for (const css of topStyles) assert.deepEqual(css, topStyles[0])
  for (const css of bottomStyles) assert.deepEqual(css, bottomStyles[0])
  await outer('image-check').click({ position: { x: 10, y: 10 }, force: true })
  await outer('video-check').click({ position: { x: 10, y: 10 }, modifiers: ['Control'], force: true })
  await page.waitForTimeout(200)
  for (const id of ['image-check', 'video-check']) assert.equal((await appearance(shell(id))).border, 'rgb(73, 83, 248)')
  for (const state of ['queued', 'generating', 'failed', 'success']) {
    graph.nodes[1].status.state = state
    await page.reload()
    await shell('image-check').waitFor()
    assert.equal((await appearance(shell('image-check'))).border, 'rgb(228, 228, 231)')
    if (state === 'queued' || state === 'generating') await shell('image-check').locator('.tc-task-node__gen-overlay').waitFor()
  }
  graph.nodes[1].status.state = 'idle'
  graph.nodes[1].ui.action = [serverAction('download', '下载')]
  graph.nodes[1].ui.editor = [{ field: 'prompt', label: '提示词', control: 'textarea' }]
  await page.reload()
  await shell('image-check').waitFor()
  await outer('image-check').click({ position: { x: 10, y: 10 }, force: true })
  await page.locator('.canvas-node-bottom-panel:visible').waitFor()
  assert.deepEqual(await appearance(page.locator('.canvas-node-top-toolbar:visible')), topStyles[0])
  assert.deepEqual(await appearance(page.locator('.canvas-node-bottom-panel:visible')), bottomStyles[0])
  assert.equal(await page.locator('.canvas-node-top-toolbar:visible button').count(), 1)
  assert.equal(await page.locator('.canvas-node-top-toolbar:visible').getByRole('button', { name: '重命名', exact: true }).count(), 0)
  assert.equal(await page.locator('.canvas-node-top-toolbar:visible').getByRole('button', { name: '复制', exact: true }).count(), 0)
  assert.equal(await page.locator('.canvas-node-top-toolbar:visible').getByRole('button', { name: '下载', exact: true }).count(), 1)
  await page.getByText('节点编辑', { exact: true }).waitFor()

  // 复制单个节点后在画布内移动鼠标，副本左上角应落在当前位置。
  await outer('text-check').click({ position: { x: 10, y: 10 }, force: true })
  await page.keyboard.press('Control+C')
  const pastePoint = { x: 480, y: 650 }
  await page.mouse.move(pastePoint.x, pastePoint.y)
  await page.keyboard.press('Control+V')
  await page.waitForFunction(() => document.querySelectorAll('.react-flow__node').length === 5)
  const pastedIds = await page.locator('.react-flow__node').evaluateAll(elements => elements.map(element => element.getAttribute('data-id')))
  const pastedId = pastedIds.find(id => id && !graph.nodes.some(node => node.id === id))
  assert.ok(pastedId)
  const pastedBox = await outer(pastedId).boundingBox()
  assert.ok(pastedBox)
  assert.ok(Math.abs(pastedBox.x - pastePoint.x) <= 3, `粘贴 X 坐标：${pastedBox.x}`)
  assert.ok(Math.abs(pastedBox.y - pastePoint.y) <= 3, `粘贴 Y 坐标：${pastedBox.y}`)
  await page.keyboard.press('Control+Z')
  await page.waitForFunction(() => document.querySelectorAll('.react-flow__node').length === 4)

  // 删除并撤销一次应恢复节点；若同一按键重复写历史，一次撤销无法恢复。
  await outer('text-check').click({ position: { x: 10, y: 10 }, force: true })
  await page.keyboard.press('Delete')
  await page.waitForFunction(() => document.querySelectorAll('.react-flow__node').length === 3)
  await page.keyboard.press('Control+Z')
  await page.waitForFunction(() => document.querySelectorAll('.react-flow__node').length === 4)

  await page.screenshot({ path: 'artifacts/node-shell/desktop.png' })
  assert.deepEqual(errors, [])
  console.log('通过：四类节点外框和状态、schema 上下操作容器、鼠标位置粘贴、单次删除与撤销；无页面异常。')
} finally {
  await browser.close()
}
