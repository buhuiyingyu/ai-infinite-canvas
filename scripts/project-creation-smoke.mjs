// 隔离验证首页和项目页直接创建未命名项目、防重复提交、失败重试与画布恢复。
import assert from 'node:assert/strict'
import { chromium, expect } from '@playwright/test'
import { installAuthSmokeFixture } from './auth-smoke-fixture.mjs'

const base = process.env.WEB_BASE || 'http://127.0.0.1:8898/design'
const browser = await chromium.launch({ channel: 'msedge', headless: true })

try {
  for (const entry of ['home', 'projects']) {
    const context = await browser.newContext()
    const page = await context.newPage()
    const errors = []
    const operationIds = []
    const flowReads = []
    const historyIds = []
    let detailReads = 0
    const project = { id: `created-${entry}`, name: '未命名项目', createdAt: '2026-11-11T00:00:00Z', updatedAt: '2026-11-11T00:00:00Z' }
    const response = { code: 200, message: '请求成功', data: {
      ...project, name: '创建验证（回执）', version: 4, coverAssetId: null, coverUrl: null, coverView: null,
      // 多项列表完整保留，使用首项；前端不检查 operationId 回显。
      operationId: 'server-operation', flowData: [
        { flowId: 'canvas-first', flowName: '回执画布', version: 0, sessionList: [{ sessionId: 'session-first', name: '新会话' }, { sessionId: 'session-other', name: '其他会话' }] },
        { flowId: 'canvas-other', flowName: '其他画布', version: 0, sessionList: [{ sessionId: 'session-unused', name: '其他会话' }] },
      ],
    } }
    page.on('pageerror', error => errors.push(error.message))
    await page.route('**/*', async route => {
      const url = new URL(route.request().url())
      if (url.origin !== new URL(base).origin) return route.abort()
      if (url.pathname === '/asset/v1/projects' && route.request().method() === 'POST') {
        const request = route.request().postDataJSON()
        assert.deepEqual(Object.keys(request).sort(), ['name', 'operationId'], '创建请求只能携带契约字段')
        assert.equal(request.name, project.name)
        assert.match(request.operationId, /^[\da-f]{8}-[\da-f]{4}-7[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i)
        const uuidTime = Number.parseInt(request.operationId.replaceAll('-', '').slice(0, 12), 16)
        assert.ok(Math.abs(uuidTime - Date.now()) < 60_000, 'UUIDv7 时间戳应对应本次创建')
        operationIds.push(request.operationId)
        await new Promise(resolve => setTimeout(resolve, 300))
        // 首页模拟无业务文案的 HTTP 500，项目页继续检查服务端业务错误提示。
        if (operationIds.length === 1) return entry === 'home'
          ? route.fulfill({ status: 500, body: '' })
          : route.fulfill({ json: { code: 500, message: '创建失败', data: null } })
        return route.fulfill({ json: response })
      }
      if (url.pathname === '/asset/v1/projects/page') return route.fulfill({ json: { code: 200, message: '请求成功', data: { items: [], nextCursor: null } } })
      // 首次进入空画布也会加载画布配置；隔离它，避免真实服务 401 中断创建回执检查。
      if (url.pathname.startsWith('/imagestudio/')) return route.fulfill({ status: 503, json: { message: '隔离测试未提供画布配置' } })
      if (url.pathname.startsWith('/asset/v1/projects/') || url.pathname.startsWith('/api/projects/')) { detailReads++; return route.fulfill({ status: 500, json: {} }) }
      if (url.pathname.startsWith('/asset/v1/flows/')) {
        const id = url.pathname.split('/').pop()
        flowReads.push(id)
        return route.fulfill({ json: { code: 200, data: {
          flowId: id, projectData: { id: project.id, name: response.data.name, version: 4 }, name: '画布 1', version: 0,
          flowList: [{ flowId: id, name: '画布 1', version: 0 }], sessionList: [{ sessionId: 'session-first', name: '新会话', version: 0 }],
          viewport: { x: 0, y: 0, zoom: 1 }, nodeList: [], createdAt: project.createdAt, updatedAt: project.updatedAt,
        } } })
      }
      if (url.pathname === '/agent-api/v1/agent/canvas/memory/context') {
        historyIds.push(route.request().postDataJSON().sessionId)
        return route.fulfill({ json: { code: 200, data: { items: [], nextCursor: null, hasMore: false, total: null, activeRun: null } } })
      }
      if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/agent-api/') || url.pathname.startsWith('/imgapi/') || url.pathname.startsWith('/sb-server/') || url.pathname.startsWith('/asset/')) return route.fulfill({ json: [] })
      return route.continue()
    })
    await installAuthSmokeFixture(page)
    await page.addInitScript(() => localStorage.setItem('canvas.aiChat.layoutPreference.v1', JSON.stringify({ mode: 'expanded', expandedWidthPx: 480 })))
    await page.goto(`${base}/${entry === 'home' ? '' : 'projects'}`)
    // 直接点击入口即提交；请求期间按钮禁用，失败后原地重试且不打开命名弹窗。
    const createButton = entry === 'projects'
      ? page.locator('.tc-pm__create-card')
      : page.getByRole('button', { name: /新建画布创作/ })
    const dialog = page.getByRole('dialog', { name: '新建项目', exact: true })
    await createButton.click()
    await expect(createButton).toBeDisabled()
    await expect(dialog).toHaveCount(0)
    assert.equal(new URL(page.url()).pathname, `/design/${entry === 'home' ? '' : 'projects'}`)
    // 等创建结束后再检查错误提示，避免在请求仍未返回时提前通过。
    await expect(createButton).toBeEnabled()
    if (entry === 'home') {
      const recent = page.locator('[aria-labelledby="recent-projects-title"]')
      await expect(recent).not.toContainText('请求失败（HTTP 500）')
      await expect(recent.getByRole('alert')).toHaveCount(0)
    } else {
      await expect(page.getByRole('alert').filter({ hasText: '创建失败' })).toBeVisible()
    }
    assert.equal(operationIds.length, 1)
    await createButton.click()
    await expect(createButton).toBeDisabled()
    await expect.poll(() => new URL(page.url()).pathname).toBe('/design/studio')
    await expect(dialog).toHaveCount(0)
    await expect(page.getByRole('button', { name: `重命名项目：${response.data.name}`, exact: true })).toBeVisible()
    // 项目标题可先于会话绑定显示，等 Studio 将会话 ID 补入地址后再核对完整参数。
    await expect.poll(() => Object.fromEntries(new URL(page.url()).searchParams)).toEqual({ projectId: project.id, flowId: 'canvas-first', sessionId: 'session-first' })
    // 当前画布默认收起聊天，显式展开后再核对会话恢复。
    const expandChat = page.getByRole('button', { name: '展开 AI 对话', exact: true })
    if (await expandChat.isVisible()) await expandChat.click()
    const composer = page.getByRole('textbox', { name: '创作需求' })
    await expect(composer).toBeEnabled()
    await expect.poll(() => historyIds.length).toBeGreaterThan(0)
    await expect.poll(() => flowReads.length).toBeGreaterThan(0)
    await page.reload()
    await expect(page.getByRole('button', { name: `重命名项目：${response.data.name}`, exact: true })).toBeVisible()
    if (await expandChat.isVisible()) await expandChat.click()
    await expect(composer).toBeEnabled()
    await expect.poll(() => flowReads.length).toBeGreaterThan(1)
    assert.ok(flowReads.every(id => id === 'canvas-first'))
    assert.ok(historyIds.every(id => id === 'session-first'))
    assert.equal(detailReads, 0, '三个 URL ID 不依赖旧项目详情')
    assert.deepEqual(Object.fromEntries(new URL(page.url()).searchParams), { projectId: project.id, flowId: 'canvas-first', sessionId: 'session-first' })
    assert.equal(operationIds.length, 2)
    assert.equal(operationIds[0], operationIds[1], '同名重试必须复用操作 ID')
    assert.deepEqual(errors, [])
    console.log(`通过：${entry} 创建回执、首项三个 ID 和 Studio 身份`)
    await context.close()
  }
  // 当前路由拒绝无项目／画布 ID 的 Studio，不再将旧首建弹窗当作可达入口。
  const context = await browser.newContext()
  const page = await context.newPage()
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin !== new URL(base).origin) return route.abort()
    if (/^\/(api|asset|agent-api|imagestudio|sb-server)\//.test(url.pathname)) return route.fulfill({ json: [] })
    return route.continue()
  })
  await installAuthSmokeFixture(page)
  await page.goto(`${base}/studio`)
  await expect(page.getByRole('alert')).toContainText('画布地址缺少有效的项目或画布标识')
  await expect(page.getByRole('link', { name: '返回项目列表' })).toBeVisible()
  await expect(page.getByRole('dialog', { name: '创建第一个画布项目' })).toHaveCount(0)
  await context.close()
  console.log('通过：无标识 Studio 显示错误入口，不展示旧首建弹窗')
} finally { await browser.close() }
