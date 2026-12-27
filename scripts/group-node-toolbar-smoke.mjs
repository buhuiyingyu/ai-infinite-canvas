// 使用隔离接口检查组节点按钮按 ui.action 的顺序和展示字段在单排工具栏显示。
import assert from 'node:assert/strict'
import { chromium } from '@playwright/test'
import { installAuthSmokeFixture } from './auth-smoke-fixture.mjs'

const base = process.env.WEB_BASE || 'http://127.0.0.1:8893/design'
const project = { id: 'group-toolbar-check', name: '组按钮验证', createdAt: '2026-10-28T00:00:00Z', updatedAt: '2026-10-28T00:00:00Z' }

// 将隔离接口的按钮字段组成对象，仅在有图标时下发 icon。
const serverAction = (id, label = id, icon, dividerBefore = false) => ({ id, label, ...(icon ? { icon } : {}), dividerBefore })

// 建立组节点和直属任务，模拟后端返回的画布图。
function makeNode(id, nodeType, groupId, x, y, width, height, action) {
  return {
    id, nodeType, kind: nodeType === 'group' ? 'group' : 'text', name: id, groupId,
    position: { x, y }, size: { width, height },
    status: { state: 'idle', progress: 0, runId: null, error: null },
    ports: [], connections: { incoming: [], outgoing: [] }, inputs: {},
    content: { selectedResultId: null, results: [] },
    ui: { editor: [], action },
  }
}

const graph = {
  format: 'canvas-graph', version: 1, graphId: 'group-toolbar-flow', revision: 0,
  name: project.name, maxGroupDepth: 1, viewport: { x: 0, y: 0, zoom: 1 },
  creationOptions: [], canvasActions: [],
  nodes: [
    makeNode('group-1', 'group', null, 220, 200, 660, 380, [serverAction('create_group_workflow', '后端工作流', 'layout-grid-add'), serverAction('run_selected_group', '后端整组执行', 'route', true)]),
    makeNode('task-1', 'task', 'group-1', 30, 80, 200, 160, []),
    makeNode('task-2', 'task', 'group-1', 340, 80, 200, 160, []),
    makeNode('task-3', 'task', null, 940, 260, 170, 140, []),
    makeNode('task-4', 'task', null, 1150, 260, 170, 140, []),
  ],
}
// 同一隔离画布提供图片编辑按钮与结果，验证动作直接打开 PoseEditor 弹窗。
const imageTask = graph.nodes.find(node => node.id === 'task-3')
imageTask.kind = 'image'
imageTask.ui.action = [serverAction('image_edit', '图片编辑', 'adjustments')]
imageTask.content = { selectedResultId: 'image-result', results: [{ id: 'image-result', mediaType: 'image', url: 'https://example.test/image.png' }] }
const flow = { id: graph.graphId, name: project.name, projectId: project.id, ownerType: 'project', ownerId: project.id, createdAt: project.createdAt, updatedAt: project.updatedAt, data: graph }
const browser = await chromium.launch({ headless: true, channel: 'msedge' })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.route('**/*', async route => {
    const url = new URL(route.request().url())
    if (url.origin !== new URL(base).origin) return route.abort()
    if (url.pathname === '/agent-api/v1/agent/canvas/skills/tags') return route.fulfill({ json: { code: 200, msg: '请求成功', data: { categories: [] } } })
    if (url.pathname === '/agent-api/v1/agent/canvas/skills/query') return route.fulfill({ json: { code: 200, msg: '请求成功', data: { skills: [], recentSkills: [], nextCursor: null, hasMore: false } } })
    if (url.pathname === '/asset/v1/projects/page') return route.fulfill({ json: { code: 200, message: '请求成功', data: { items: [project], nextCursor: null } } })
    if (!url.pathname.startsWith('/api/')) return route.continue()
    if (url.pathname === `/api/flows/${flow.id}`) return route.fulfill({ json: flow })
    if (url.pathname === '/api/flows') return route.fulfill({ json: [flow] })
    return route.fulfill({ json: [] })
  })
  await installAuthSmokeFixture(page)
  await page.goto(`${base}/studio?projectId=${project.id}&flowId=${flow.id}&ownerType=project&ownerId=${project.id}`)
  const group = page.locator('.react-flow__node-groupNode').first()
  await group.waitFor()
  await group.locator('[title="拖这里移动组"]').click()
  const nodeToolbar = page.locator('.react-flow__node-toolbar .canvas-node-top-toolbar')
  const selectionToolbar = page.getByRole('toolbar', { name: '框选操作栏' })
  await nodeToolbar.waitFor()
  // 读取实际按钮名称，确认接口文案生效且固定按钮仍排在末尾。
  const names = locator => locator.getByRole('button').evaluateAll(buttons => buttons.map(button => button.getAttribute('aria-label') || button.textContent?.trim()))
  assert.deepEqual(await names(nodeToolbar), ['后端工作流', '后端整组执行', '解组', '更多'])
  assert.equal(await nodeToolbar.getByRole('button', { name: '后端工作流' }).locator('.tabler-icon-layout-grid-add').count(), 1)
  assert.equal(await nodeToolbar.getByRole('button', { name: '后端整组执行' }).locator('.tabler-icon-route').count(), 1)
  assert.equal(await nodeToolbar.locator('.top-toolbar-divider').count(), 1)
  assert.equal(await nodeToolbar.getByRole('button', { name: '解组' }).locator('svg').count(), 1)
  // 菜单三个子项由前端固定提供，不需要接口下发。
  await nodeToolbar.getByRole('button', { name: '更多' }).click()
  assert.deepEqual((await page.getByRole('menuitem').allTextContents()).map(label => label.trim()), ['紧凑排序', '链路排序', '单列排序'])
  await page.keyboard.press('Escape')
  assert.equal(await selectionToolbar.count(), 0)
  // 混合选区没有唯一的组执行目标；再次单选组后恢复组按钮。
  await page.locator('.react-flow__node[data-id="task-3"]').click({ modifiers: ['Control'] })
  await nodeToolbar.waitFor({ state: 'hidden' })
  await page.locator('.react-flow__pane').click({ position: { x: 20, y: 20 } })
  await group.locator('[title="拖这里移动组"]').click()
  await nodeToolbar.waitFor()
  const nodeBounds = await nodeToolbar.boundingBox()
  const groupName = group.getByRole('button', { name: '重命名：group-1' })
  const nameRegion = group.locator('[title="拖这里移动组"]')
  const displayRegion = await nameRegion.boundingBox()
  const nameBounds = await groupName.boundingBox()
  assert.ok(nodeBounds && nameBounds && displayRegion)
  assert.ok(nodeBounds.y + nodeBounds.height + 7 <= nameBounds.y)
  assert.equal(await group.getByRole('button', { name: '编辑组名' }).count(), 0)
  await groupName.dblclick()
  const nameInput = group.locator('input')
  await nameInput.waitFor()
  const editRegion = await nameRegion.boundingBox()
  const inputBounds = await nameInput.boundingBox()
  assert.ok(editRegion && inputBounds)
  // 展示与编辑共用固定标题槽，输入框使用组内可用宽度。
  for (const side of ['x', 'y', 'width', 'height']) assert.ok(Math.abs(displayRegion[side] - editRegion[side]) < 1)
  assert.ok(Math.abs(inputBounds.width - editRegion.width) < 1)
  await nameInput.press('Escape')
  assert.equal(await nameInput.count(), 0)
  // 保留的组节点解组按钮仍执行绑定的 handlerFile。
  await nodeToolbar.getByRole('button', { name: '解组' }).click()
  await page.locator('.react-flow__node[data-id="group-1"]').waitFor({ state: 'detached' })
  graph.nodes[0].ui.action = []
  await page.reload()
  await group.waitFor()
  await group.locator('[title="拖这里移动组"]').click()
  // 组节点接口按钮清空后，解组与更多仍在同一排。
  await nodeToolbar.waitFor()
  assert.deepEqual(await names(nodeToolbar), ['解组', '更多'])
  await nodeToolbar.getByRole('button', { name: '更多' }).click()
  assert.deepEqual((await page.getByRole('menuitem').allTextContents()).map(label => label.trim()), ['紧凑排序', '链路排序', '单列排序'])
  await page.keyboard.press('Escape')
  // 组名双击入口不依赖 ui.action，也不再显示独立铅笔。
  assert.equal(await group.getByRole('button', { name: '编辑组名' }).count(), 0)
  await groupName.dblclick()
  await group.locator('input').waitFor()
  await group.locator('input').press('Escape')
  assert.equal(await selectionToolbar.count(), 0)
  await page.locator('.react-flow__node[data-id="task-3"]').click()
  await page.getByRole('button', { name: '图片编辑' }).click()
  await page.locator('.pose-editor__modal').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('.react-flow__pane').click({ position: { x: 20, y: 20 } })
  await page.locator('.react-flow__node[data-id="task-3"]').click()
  await page.locator('.react-flow__node[data-id="task-4"]').click({ modifiers: ['Control'] })
  await selectionToolbar.waitFor()
  assert.deepEqual(await names(selectionToolbar), ['已选中 2 个节点', '打组'])
  await selectionToolbar.getByRole('button', { name: '打组' }).click()
  await page.waitForFunction(() => document.querySelectorAll('.react-flow__node-groupNode').length === 2)
  assert.equal(await selectionToolbar.getByRole('button', { name: '打组' }).count(), 0)
  assert.equal(await selectionToolbar.count(), 0)
  await group.locator('[title="拖这里移动组"]').click({ modifiers: ['Control'] })
  await selectionToolbar.waitFor({ state: 'hidden' })
  // 最后执行固定排序项，避免节点重排影响前面的选区检查。
  await page.locator('.react-flow__pane').click({ position: { x: 20, y: 20 } })
  await group.locator('[title="拖这里移动组"]').click()
  await nodeToolbar.getByRole('button', { name: '更多' }).click()
  await page.getByRole('menuitem', { name: '紧凑排序' }).click()
  assert.deepEqual(errors, [])
  console.log('通过：后端组按钮顺序、文案、图标与分隔线生效，固定组入口、空按钮列表、排序点击及混选隐藏均正常。')
} finally {
  await browser.close()
}
