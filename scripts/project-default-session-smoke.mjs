// 隔离验证项目卡片以三个 ID 进入画布、唯一后端绑定、刷新恢复和异常绑定拒绝。
import assert from 'node:assert/strict'
import { chromium, expect } from '@playwright/test'
import { installAuthSmokeFixture } from './auth-smoke-fixture.mjs'

const base = process.env.WEB_BASE || 'http://127.0.0.1:8911/design'
const origin = new URL(base).origin
const project = { id: 'project-first', name: '首项项目', createdAt: '2026-11-09', updatedAt: '2026-11-09' }
const first = { id: 'session-first', title: '首会话', createdAt: '2026-11-09' }
const canvases = [
  { id: 'canvas-first', sessions: [first, { ...first, id: 'session-second' }] },
  { id: 'canvas-second', sessions: [{ ...first, id: 'session-third' }] },
]
// 返回最小合法画布文档，画布读取顺序由实际请求记录验证。
function flow(id) {
  return { id, name: project.name, projectId: project.id, ownerId: project.id, ownerType: 'project',
    createdAt: project.createdAt, updatedAt: project.updatedAt,
    data: { format: 'canvas-graph', version: 1, graphId: id, revision: 0, name: project.name,
      maxGroupDepth: 1, viewport: { x: 0, y: 0, zoom: 1 }, creationOptions: [], canvasActions: [], nodes: [] } }
}
const browser = await chromium.launch({ channel: 'msedge', headless: true })
try {
  for (const scenario of ['single', 'home-card', 'projects-card', 'card-error', 'multiple', 'empty-sessions', 'empty-canvases']) {
    const cardEntry = scenario === 'home-card' || scenario === 'projects-card' || scenario === 'card-error'
    const singleBinding = scenario === 'single' || cardEntry
    const context = await browser.newContext()
    const page = await context.newPage()
    const errors = []
    const historyKeys = []
    const sessionIds = []
    const flowReads = []
    const unexpected = []
    const projectPages = []
    const studioEntries = []
    let detailReads = 0
    page.on('pageerror', error => errors.push(error.message))
    page.on('framenavigated', frame => {
      if (frame === page.mainFrame() && new URL(frame.url()).pathname === '/design/studio') studioEntries.push(frame.url())
    })
    await page.addInitScript(() => localStorage.setItem('canvas.aiChat.layoutPreference.v1', JSON.stringify({ mode: 'expanded', expandedWidthPx: 480 })))
    await page.route('**/*', async route => {
      const request = route.request()
      const url = new URL(request.url())
      if (url.origin !== origin) return route.abort()
      const path = url.pathname
      if (path === '/asset/v1/projects/page') {
        projectPages.push(request.postDataJSON().size)
        return route.fulfill({ json: { code: 200, message: '请求成功', data: { items: [project], nextCursor: null } } })
      }
      if (path === `/api/projects/${project.id}`) {
        detailReads++
        if (scenario === 'card-error') return route.fulfill({ status: 503, json: { message: '项目详情暂不可用' } })
        return route.fulfill({ json: { ...project, canvases: scenario === 'empty-canvases' ? [] : scenario === 'empty-sessions' ? [{ ...canvases[0], sessions: [] }] : singleBinding ? [{ ...canvases[0], sessions: [first] }] : canvases } })
      }
      if (path.startsWith('/api/flows/')) {
        const id = path.split('/').pop()
        flowReads.push(id)
        return route.fulfill({ json: flow(id) })
      }
      if (path === '/agent-api/v1/agent/session') {
        assert.equal(request.headers()['x-agent-name'], 'muse_canvas')
        assert.equal(request.headers()['x-menu-path'], new URL(page.url()).pathname)
        sessionIds.push('unexpected')
        return route.fulfill({ status: 500, json: {} })
      }
      if (path === '/agent-api/v1/agent/canvas/memory/context') {
        historyKeys.push(request.postDataJSON().sessionId)
        return route.fulfill({ json: { code: 200, data: { items: [], nextCursor: null, hasMore: false, total: null, activeRun: null } } })
      }
      if (path === '/imagestudio/imgapi/v1/canvas/config/models') return route.fulfill({ json: { code: 200, data: { models: [] } } })
      if (path.startsWith('/imagestudio/')) return route.fulfill({ status: 503, json: { message: '隔离测试未提供画布配置' } })
      if (path.startsWith('/api/') || path.startsWith('/agent-api/') || path.startsWith('/asset/')) {
        if (request.method() !== 'GET' && !path.endsWith('/assets/list')) unexpected.push(`${request.method()} ${path}`)
        return route.fulfill({ json: [] })
      }
      return route.continue()
    })
    await installAuthSmokeFixture(page)
    if (cardEntry) {
      await page.goto(`${base}/${scenario === 'projects-card' ? 'projects' : ''}`)
      await page.locator(scenario === 'projects-card' ? '.tc-pm__project-link' : '.workspace-home__project').click()
    } else {
      await page.goto(`${base}/studio?projectId=${project.id}&flowId=canvas-second`)
    }
    if (scenario === 'empty-canvases') {
      await expect(page).toHaveURL(`${base}/projects`)
      assert.deepEqual(flowReads, [])
      const entry = page.locator('.tc-pm__project-link')
      assert.equal(await entry.getAttribute('href'), `/design/projects/${project.id}`)
      await entry.click()
      await expect.poll(() => detailReads).toBe(2)
      await expect(page).toHaveURL(`${base}/projects`)
      assert.deepEqual(flowReads, [], '空画布卡片不得进入 Studio 读取画布')
    } else if (scenario === 'card-error') {
      await expect(page).toHaveURL(`${base}/projects`)
      await expect(page.getByText('项目详情暂不可用', { exact: true })).toBeVisible()
      assert.deepEqual(studioEntries, [], '详情失败时不拼接缺少身份的 Studio 地址')
      assert.deepEqual(flowReads, [])
      assert.deepEqual(historyKeys, [])
    } else if (singleBinding) {
      await expect.poll(() => new URL(page.url()).searchParams.get('flowId')).toBe('canvas-first')
      const chat = page.getByRole('dialog', { name: 'AI 对话', exact: true })
      await expect(chat).toBeVisible()
      await expect(chat.getByRole('tab')).toHaveCount(0)
      for (const name of ['开启新对话', '新建会话', '画布会话', '关闭标签']) {
        await expect(chat.getByRole('button', { name, exact: true })).toHaveCount(0)
      }
      await expect(chat.getByRole('textbox', { name: '创作需求' })).toBeEnabled()
      assert.ok(historyKeys.length > 0)
      assert.equal(sessionIds.length, 0)
      assert.ok(historyKeys.every(key => key === first.id))
      assert.equal(detailReads, 1, '画布和聊天必须共用一次项目绑定读取')
      const expectedIds = { projectId: project.id, flowId: 'canvas-first', sessionId: first.id }
      assert.deepEqual(Object.fromEntries(new URL(page.url()).searchParams), expectedIds)
      if (cardEntry) {
        assert.ok(studioEntries.length > 0)
        assert.deepEqual(Object.fromEntries(new URL(studioEntries[0]).searchParams), expectedIds, '卡片首次进入 Studio 即携带三个 ID')
        assert.deepEqual(projectPages, [scenario === 'home-card' ? 3 : 20], '卡片进入后无需再次加载项目分页选择身份')
      }
      {
        await page.reload()
        await expect(chat.getByRole('textbox', { name: '创作需求' })).toBeEnabled()
        assert.equal(sessionIds.length, 0, '刷新复用后端会话绑定')
      }
      assert.ok(flowReads.every(id => id === 'canvas-first'), 'URL 第二张画布不得被读取')
    }
    if (scenario === 'multiple' || scenario === 'empty-sessions') {
      await expect(page.getByText(/需要唯一.*绑定/).first()).toBeVisible()
      assert.deepEqual(historyKeys, [])
      assert.deepEqual(flowReads, [])
    }
    assert.deepEqual(sessionIds, [])
    assert.deepEqual(unexpected, [], '不得额外创建项目或画布')
    assert.deepEqual(errors, [])
    console.log(`通过：生产唯一绑定入口 ${scenario}`)
    await context.close()
  }
} finally { await browser.close() }
