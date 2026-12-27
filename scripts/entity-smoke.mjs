// 隔离验证空间与画布主体选择、管理接口、无会话上传与 AI 及失败重试，不请求真实服务。
import assert from 'node:assert/strict'
import { chromium } from '@playwright/test'
import { installAuthSmokeFixture } from './auth-smoke-fixture.mjs'

const base = (process.env.WEB_BASE || 'http://127.0.0.1:8893/design').replace(/\/$/, '')
const image = `${new URL(base).origin}/__entity-smoke-image.svg`
const project = { version: 4, id: 'entity-smoke-project', name: '主体检查项目', createdAt: '2026-10-26T00:00:00Z', updatedAt: '2026-10-26T00:00:00Z' }
const entity = {
  entity_id: 'entity-smoke-1', scope: 'personal', entity_type: 'character', name: '测试主体', description: '用于检查入口',
  prompt: '测试提示词', main_view: {
    asset_id: 'asset-main-1', url: image, thumbnail_url: '', http_url: image, thumbnail_http_url: image,
    width: 900, height: 1600, aspect_ratio: '9:16', view_role: 'main', sort_order: 0,
  },
  main_status: 'ready', multi_views_status: 'ready', source: 'upload', source_session_id: '',
  attributes: {}, tags: [], created_at: project.createdAt, updated_at: project.updatedAt,
}
const graph = {
  format: 'canvas-graph', version: 1, graphId: 'flow-entity-smoke', revision: 0,
  name: project.name, maxGroupDepth: 1, viewport: { x: 0, y: 0, zoom: 1 },
  creationOptions: [], canvasActions: [], nodes: [],
}
const flow = { id: graph.graphId, name: graph.name, projectId: project.id, ownerType: 'project', ownerId: project.id, createdAt: project.createdAt, updatedAt: project.updatedAt, data: graph }
const browser = await chromium.launch({ headless: true, channel: 'msedge' })

try {
  const context = await browser.newContext()
  const page = await context.newPage()
  const errors = []
  let sessions = 0
  let deleted = 0
  let created = null
  let updated = null
  const unexpectedSelectionRequests = []
  const spaceRequests = []
  let paginateSpace = false
  let failNextPage = false
  let omitMultiViews = false
  let failNextUpdate = false
  let failNextDelete = false
  page.on('pageerror', (error) => errors.push(error.message))
  await installAuthSmokeFixture(page)
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.origin !== new URL(base).origin) return route.abort()
    const path = url.pathname
    if (path === '/__entity-smoke-image.svg') return route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1600"/>' })
    if (path === '/__entity-smoke-upload') {
      assert.equal(route.request().method(), 'PUT')
      assert.equal(route.request().headers().authorization, undefined)
      return route.fulfill({ status: 200 })
    }
    if (path === '/agent-api/v1/agent/session') {
      sessions += 1
      return route.abort()
    }
    if (path === '/asset/v1/entity/canvas/page') {
      const body = route.request().postDataJSON()
      assert.deepEqual(Object.keys(body).sort(), body.cursor
        ? ['cursor', 'entity_type', 'query', 'scope', 'size'] : ['entity_type', 'query', 'scope', 'size'])
      assert.equal(typeof body.query, 'string')
      if (body.cursor) assert.equal(typeof body.cursor, 'string')
      assert.equal(body.size, 20)
      const inSpace = new URL(page.url()).pathname === `${new URL(base).pathname}/spaces`
      if (inSpace) {
        assert.equal(body.scope, 'personal')
        spaceRequests.push(body)
      }
      if (body.query === '接口异常') return route.fulfill({ json: { code: 500, message: '主体查询失败' } })
      if (body.query === 'HTTP异常') return route.fulfill({ status: 503, json: { message: '主体服务暂不可用' } })
      if (body.query === '可选空页') return route.fulfill({ json: { code: 200, message: '请求成功', data: { has_more: false, total: 0 } } })
      if (body.cursor && failNextPage) {
        failNextPage = false
        return route.fulfill({ status: 503, json: { message: '主体翻页失败' } })
      }
      const nextPage = body.cursor === 'entity-smoke-next'
      const hasMore = paginateSpace && inSpace && body.entity_type === 'character' && !body.query && !nextPage
      const item = { ...entity, scope: body.scope, entity_type: body.entity_type,
        ...(body.query === '可空字段' ? { description: null, prompt: null, source_session_id: null, main_view: { ...entity.main_view, thumbnail_url: null, http_url: null, thumbnail_http_url: null, aspect_ratio: null } } : {}),
        ...(nextPage ? { entity_id: 'entity-smoke-2', name: '第二页主体' } : {}) }
      // 先复现真实服务的五条末页数据与 null 游标，再覆盖正常游标翻页。
      const items = inSpace && !paginateSpace
        ? Array.from({ length: 5 }, (_, index) => index === 0 ? item : {
          ...item, entity_id: `entity-terminal-${index}`, name: `末页主体 ${index}`,
        }) : [item]
      return route.fulfill({ json: { code: 200, message: '请求成功', data: {
        items, next_cursor: hasMore ? 'entity-smoke-next' : null, has_more: hasMore, total: items.length === 5 ? 5 : hasMore || nextPage ? 2 : 1,
      } } })
    }
    if (path.startsWith('/asset/v1/entity/session/') || path === '/asset/v1/entity/page') {
      unexpectedSelectionRequests.push(path)
      return route.abort()
    }
    if (path === `/asset/v1/entity/${entity.entity_id}` && route.request().method() === 'DELETE') {
      deleted += 1
      if (failNextDelete) {
        failNextDelete = false
        return route.fulfill({ json: { code: 200, message: '请求成功', data: { entity_id: entity.entity_id, collected: true } } })
      }
      return route.fulfill({ json: { code: 200, message: '请求成功', data: { entity_id: entity.entity_id, collected: false } } })
    }
    if (path === `/asset/v1/entity/${entity.entity_id}`) {
      assert.equal(route.request().method(), 'GET')
      return route.fulfill({ json: { code: 200, message: '请求成功', data: {
        ...entity, ...(omitMultiViews ? {} : { multi_views: [{ asset_id: 'asset-ref-1', url: image, width: 1600, height: 900 }] }),
      } } })
    }
    if (path === '/asset/v1/entity/create') {
      created = route.request().postDataJSON()
      assert.equal(route.request().method(), 'POST')
      assert.ok(!('source_session_id' in created))
      return route.fulfill({ json: { code: 200, message: '请求成功', data: { entity_id: 'entity-created', created_at: project.createdAt, updated_at: project.updatedAt } } })
    }
    if (path === '/asset/v1/entity/update') {
      updated = route.request().postDataJSON()
      assert.equal(route.request().method(), 'PUT')
      if (failNextUpdate) {
        failNextUpdate = false
        return route.fulfill({ status: 503, json: { message: '主体更新失败，请重试' } })
      }
      Object.assign(entity, updated)
      return route.fulfill({ json: { code: 200, message: '请求成功', data: null } })
    }
    if (path === '/imagestudio/imgapi/v1/image/async_upload') {
      const body = route.request().postDataJSON()
      assert.equal(body.source_system, 'MUSE')
      assert.equal(body.is_canva, false)
      assert.equal(body.files[0].file_type, 'image')
      assert.equal(body.files.length, 1)
      assert.equal('file_name' in body, false)
      assert.equal('duration' in body.files[0], false)
      assert.equal(body.files[0].duration_milliseconds, null)
      assert.equal(body.files[0].duration_seconds, null)
      assert.equal(body.files[0].resolution, '1K')
      assert.equal(body.files[0].fps, null)
      assert.equal(route.request().headers()['x-menu-path'], new URL(page.url()).pathname)
      return route.fulfill({ json: { code: 200, data: { items: [{ asset_id: 'asset-uploaded', content_type: 'image/png',
        duration_milliseconds: null, duration_seconds: null, resolution: body.files[0].resolution, fps: null,
        upload_url: `${new URL(base).origin}/__entity-smoke-upload` }] } } })
    }
    if (path === '/imagestudio/imgapi/v1/image/upload_result') {
      assert.equal(route.request().method(), 'POST')
      return route.fulfill({ json: { code: 200, data: { items: route.request().postDataJSON().asset_ids.map(assetId => ({ asset_id: assetId,
        http_url: image, url: image, width: 90, height: 160, size: null, result_data: null,
        duration_milliseconds: null, duration_seconds: null, resolution: '90P', fps: null,
      })) } } })
    }
    if (path === '/imagestudio/imgapi/v1/canvas/entity/image/reason') {
      assert.ok(!('session_id' in route.request().postDataJSON()))
      assert.ok(route.request().postDataJSON().meta.client_ts < 100000000000)
      return route.fulfill({ json: { code: 200, data: { url: image, description: 'AI 主体描述', prompt: 'AI 提示词', logic_type: 'character' } } })
    }
    if (path === '/imagestudio/imgapi/v1/canvas/entity/reference/create') {
      assert.ok(!('session_id' in route.request().postDataJSON()))
      assert.ok(route.request().postDataJSON().meta.client_ts < 100000000000)
      return route.fulfill({ json: { code: 200, data: { multi_view: { asset_detail: { asset_id: 'asset-generated', url: image, width: 1600, height: 900 } } } } })
    }
    if (path === '/asset/v1/projects/page') return route.fulfill({ json: { code: 200, message: '请求成功', data: { items: [project], nextCursor: null } } })
    if (path === `/asset/v1/projects/${project.id}`) return route.fulfill({ json: { code: 200, data: {
      ...project, version: 0, coverView: null, flows: { items: [{ flowId: flow.id, projectId: project.id,
        name: project.name, version: 0, createdAt: project.createdAt, updatedAt: project.updatedAt,
        sessions: { items: [{ sessionId: 'bound-chat-session', name: '测试会话', version: 0, createdAt: project.createdAt, updatedAt: project.updatedAt }] } }] },
    } } })
    if (path === '/agent-api/v1/agent/canvas/memory/context') return route.fulfill({ json: {
      code: 200, data: { items: [], nextCursor: null, hasMore: false, total: 0, activeRun: null },
    } })
    if (path === '/imagestudio/imgapi/v1/canvas/config/models') return route.fulfill({ json: { code: 200, data: { models: [] } } })
    if (path.startsWith('/imagestudio/')) return route.fulfill({ status: 503, json: { message: '隔离测试未提供画布配置' } })
    if (path === '/api/flows') return route.fulfill({ json: [flow] })
    if (path === `/asset/v1/flows/${flow.id}`) return route.fulfill({ json: { code: 200, data: {
      flowId: flow.id, projectData: { id: project.id, name: project.name, version: 4 }, name: flow.name, version: 0,
      createdAt: flow.createdAt, updatedAt: flow.updatedAt, viewport: graph.viewport,
      flowList: [{ flowId: flow.id, name: flow.name, version: 0 }], sessionList: [{ sessionId: 'bound-chat-session', name: '测试会话', version: 0 }], nodeList: [],
    } } })
    if (path.startsWith('/api/')) return route.fulfill({ json: [] })
    return route.continue()
  })

  // 空间页选择只显示本地操作条；未点击新建按钮时不创建项目或会话。
  await page.goto(`${base}/spaces`)
  const spaceCatalog = page.locator('div[aria-label="Entity 主体"]')
  await spaceCatalog.getByText('测试主体', { exact: true }).waitFor()
  await spaceCatalog.getByRole('button', { name: '管理测试主体' }).first().click()
  await page.getByRole('menuitem', { name: '编辑' }).click()
  const previewDialog = page.getByRole('dialog', { name: '编辑主体' })
  await previewDialog.getByRole('img', { name: '主体主视图' }).waitFor()
  // 三类主图共用较矮的 6:5 外框，图片适配整个框，分类不再增加内部白底比例框。
  for (const category of ['角色', '道具/产品', '场景', '角色']) {
    await previewDialog.getByText(category, { exact: true }).click()
    const preview = await previewDialog.getByRole('img', { name: '主体主视图' }).evaluate((image) => {
      const area = image.parentElement
      const frame = image.closest('section')
      return {
        frame: frame.getBoundingClientRect().toJSON(),
        area: area.getBoundingClientRect().toJSON(),
        frameBackground: getComputedStyle(frame).backgroundColor,
        areaBackground: getComputedStyle(area).backgroundColor,
        fit: getComputedStyle(image).objectFit,
      }
    })
    assert.ok(Math.abs(preview.frame.width / preview.frame.height - 6 / 5) <= 0.01, `${category} 主视图外框保持 6:5`)
    assert.ok(Math.abs(preview.area.width - preview.frame.width) <= 1 && Math.abs(preview.area.height - preview.frame.height) <= 1, `${category} 主图展示区域覆盖整个外框`)
    assert.notEqual(preview.frameBackground, 'rgb(255, 255, 255)', '未被原图覆盖的空间保留渐变底色')
    assert.equal(preview.areaBackground, 'rgba(0, 0, 0, 0)', '主图不叠加内部白底补边')
    assert.equal(preview.fit, 'contain', '原图在展示区域内完整显示')
  }
  await page.setViewportSize({ width: 390, height: 620 })
  await page.waitForTimeout(250)
  const editorScroll = previewDialog.getByTestId('entity-editor-scroll')
  const editorHeader = previewDialog.locator('[data-slot="dialog-header"]')
  const editorFooter = previewDialog.getByRole('button', { name: '保存主体' }).locator('..')
  const headerBefore = await editorHeader.boundingBox()
  const footerBefore = await editorFooter.boundingBox()
  const editorBounds = await previewDialog.boundingBox()
  const scrollSize = await editorScroll.evaluate((element) => ({ height: element.clientHeight, contentHeight: element.scrollHeight }))
  assert.ok(editorBounds && editorBounds.height <= 589 && editorBounds.y >= 0, `窄屏弹窗限制在动态视口内：${JSON.stringify(editorBounds)}`)
  assert.ok(scrollSize.contentHeight > scrollSize.height, '窄屏仅中间表单需要滚动')
  await editorScroll.evaluate((element) => { element.scrollTop = element.scrollHeight })
  assert.ok(await editorScroll.evaluate((element) => element.scrollTop) > 0, '中间表单可以滚动到底部')
  const headerAfter = await editorHeader.boundingBox()
  const footerAfter = await editorFooter.boundingBox()
  assert.ok(Math.abs(headerAfter.y - headerBefore.y) <= 1 && Math.abs(footerAfter.y - footerBefore.y) <= 1, '滚动时标题栏与操作区位置不变')
  assert.ok(footerAfter.y + footerAfter.height <= 620, '窄屏保存按钮保持可见')
  await page.setViewportSize({ width: 1280, height: 800 })
  await previewDialog.getByRole('button', { name: '取消' }).click()
  await previewDialog.waitFor({ state: 'hidden' })
  assert.equal(await spaceCatalog.getByRole('button', { name: /^管理/ }).count(), 5, '个人库主体保留管理菜单')
  assert.equal(await spaceCatalog.getByRole('button', { name: '添加角色主体' }).count(), 1, '个人库保留新建入口')
  assert.equal(await spaceCatalog.locator('article').count(), 5, 'null 末页游标不得阻止五条主体数据展示')
  assert.equal(await spaceCatalog.getByRole('alert').count(), 0, '有效末页不得显示列表响应无效')
  assert.equal(await spaceCatalog.getByRole('button', { name: '加载更多' }).count(), 0, '末页不显示加载更多')
  assert.equal(sessions, 0, '直接进入空间页不得申请会话')
  assert.equal(await spaceCatalog.getByRole('button', { name: '加入会话', exact: true }).count(), 0)
  const spaceToolbar = page.getByRole('toolbar', { name: 'Entity 批量操作' })
  await spaceCatalog.locator('article').first().click()
  await spaceToolbar.getByText('已选择 1 项').waitFor()
  assert.equal(await spaceToolbar.getByRole('button', { name: '新建画布添加' }).isEnabled(), true)
  assert.equal(await spaceToolbar.getByRole('button', { name: /删除/ }).count(), 0, '空间页不提供批量删除')
  await spaceCatalog.getByRole('button', { name: /^管理/ }).first().click()
  assert.equal(await spaceToolbar.getByText('已选择 1 项').count(), 1, '管理菜单不改变选择')
  await page.keyboard.press('Escape')
  await spaceToolbar.getByRole('button', { name: '取消全部选择' }).click()
  await spaceToolbar.waitFor({ state: 'detached' })
  await spaceCatalog.locator('article').first().click()
  paginateSpace = true
  await spaceCatalog.getByRole('button', { name: '产品与道具', exact: true }).click()
  await spaceToolbar.getByText('已选择 1 项').waitFor()
  await spaceCatalog.getByRole('button', { name: '添加产品与道具主体' }).waitFor()
  await spaceCatalog.getByRole('button', { name: '角色', exact: true }).click()
  // 翻页异常保留首屏数据和游标，由列表底部提示并允许重试。
  failNextPage = true
  await spaceCatalog.getByRole('button', { name: '加载更多' }).click()
  await spaceCatalog.getByRole('alert').filter({ hasText: '主体翻页失败' }).waitFor()
  assert.equal(await spaceCatalog.locator('article').count(), 1)
  await spaceCatalog.getByRole('button', { name: '重试' }).click()
  await spaceCatalog.getByText('第二页主体', { exact: true }).waitFor()
  assert.equal(spaceRequests.at(-1).cursor, 'entity-smoke-next')
  assert.equal(await spaceCatalog.locator('article').count(), 2, '加载 null 游标末页后保留前后两页数据')
  assert.equal(await spaceCatalog.getByRole('alert').count(), 0)
  await spaceCatalog.getByText('没有更多数据', { exact: true }).waitFor()
  await spaceCatalog.getByRole('button', { name: '场景', exact: true }).click()
  await spaceCatalog.getByText('测试主体', { exact: true }).waitFor()
  assert.equal(spaceRequests.at(-1).entity_type, 'scene')
  await Promise.all([
    page.waitForResponse((response) => new URL(response.url()).pathname === '/asset/v1/entity/canvas/page'
      && response.request().postDataJSON().query === '测试'),
    spaceCatalog.getByRole('textbox', { name: '搜索主体' }).fill('测试'),
  ])
  await spaceCatalog.getByText('测试主体', { exact: true }).waitFor()
  assert.equal(sessions, 0, '空间筛选与翻页不得申请会话')
  assert.deepEqual(unexpectedSelectionRequests, [])

  // Schema 允许可空展示字段，以及省略空页的 items 和 next_cursor。
  await spaceCatalog.getByRole('textbox', { name: '搜索主体' }).fill('可空字段')
  await spaceCatalog.getByText('暂无描述', { exact: true }).waitFor()
  await spaceCatalog.getByRole('textbox', { name: '搜索主体' }).fill('可选空页')
  await page.waitForResponse((response) => new URL(response.url()).pathname === '/asset/v1/entity/canvas/page'
    && response.request().postDataJSON().query === '可选空页')
  await spaceCatalog.locator('article').waitFor({ state: 'hidden' })
  assert.equal(await spaceCatalog.getByRole('button', { name: '添加场景主体' }).count(), 1)

  // 业务码失败和 HTTP 异常沿用统一请求层，仅通过 toast 告知用户。
  await spaceCatalog.getByRole('textbox', { name: '搜索主体' }).fill('接口异常')
  await page.locator('[data-sonner-toast][data-type="error"]').filter({ hasText: '主体查询失败' }).waitFor()
  assert.equal(await spaceCatalog.getByRole('alert').count(), 0)
  await spaceCatalog.getByRole('textbox', { name: '搜索主体' }).fill('HTTP异常')
  await page.locator('[data-sonner-toast][data-type="error"]').filter({ hasText: '主体服务暂不可用' }).waitFor()
  assert.equal(await spaceCatalog.getByRole('alert').count(), 0)
  await spaceCatalog.getByRole('textbox', { name: '搜索主体' }).fill('测试')
  await spaceCatalog.getByText('测试主体', { exact: true }).waitFor()
  assert.equal(await spaceToolbar.getByText('已选择 1 项').count(), 1, '空间页跨分类和搜索保留勾选数量')

  await page.goto(`${base}/studio?projectId=${project.id}&flowId=${flow.id}&sessionId=bound-chat-session`)
  await page.getByRole('button', { name: '展开 AI 对话' }).click()
  const entityButton = page.getByRole('button', { name: 'Entity 主体' })
  await entityButton.click({ timeout: 10000 }).catch(async (cause) => {
    // 保留启动失败的页面线索，区分夹具阻塞与主体浮层自身异常。
    console.error('画布入口诊断', { url: page.url(), errors, body: (await page.locator('body').innerText()).slice(0, 1200) })
    throw cause
  })
  await page.getByText('测试主体', { exact: true }).waitFor()
  assert.equal(sessions, 0, '画布列表同样不得申请会话')
  const canvasCatalog = page.locator('div[aria-label="Entity 主体"]')
  const selection = canvasCatalog.getByRole('button', { name: /选择测试主体/ })
  await selection.focus()
  await page.keyboard.press('Space')
  assert.equal(await selection.getAttribute('aria-pressed'), 'true', '支持键盘勾选')
  await canvasCatalog.getByRole('button', { name: '加入会话', exact: true }).click()
  const chatEntities = page.getByLabel('已加入的 Entity')
  await chatEntities.getByText('测试主体', { exact: true }).waitFor()
  assert.equal(await chatEntities.locator('img').first().getAttribute('src'), image, '聊天标签显示主体主图')
  await entityButton.focus()
  await page.keyboard.press('Enter')
  assert.equal(await selection.getAttribute('aria-pressed'), 'false', '重新打开不保留弹窗勾选')
  await selection.click()
  const nodeCountBeforeAdd = await page.locator('.react-flow__node').count()
  assert.equal(await canvasCatalog.getByRole('button', { name: '添加到画布', exact: true }).isEnabled(), true, '画布添加入口已接入转换')
  assert.equal(await page.locator('.react-flow__node').count(), nodeCountBeforeAdd, '勾选不创建节点')
  await canvasCatalog.getByRole('textbox', { name: '搜索主体' }).fill('不存在')
  await canvasCatalog.getByText('已选择 1 项').first().waitFor()
  assert.equal(await canvasCatalog.getByRole('toolbar', { name: 'Entity 批量操作' }).count(), 1, '搜索切换保留操作条')
  await canvasCatalog.getByRole('textbox', { name: '搜索主体' }).fill('')
  await selection.waitFor()
  assert.equal(await selection.getAttribute('aria-pressed'), 'true', '搜索恢复后已选主体仍选中')
  await canvasCatalog.getByRole('button', { name: '取消全部选择' }).click()
  assert.equal(await chatEntities.getByText('测试主体', { exact: true }).count(), 1, '取消不影响聊天区已有主体')
  assert.equal(await selection.getAttribute('aria-pressed'), 'false', '取消清空弹窗草稿')
  assert.equal(await canvasCatalog.isVisible(), true, '取消后弹窗保持打开')
  await selection.click()
  await page.keyboard.press('Escape')
  await entityButton.focus()
  await page.keyboard.press('Enter')
  assert.equal(await selection.getAttribute('aria-pressed'), 'false', 'Escape 丢弃未确认勾选')
  await selection.click()
  await page.getByRole('button', { name: 'Skill', exact: true }).click()
  await entityButton.focus()
  await page.keyboard.press('Enter')
  assert.equal(await selection.getAttribute('aria-pressed'), 'false', '外部关闭丢弃未确认勾选')
  await selection.click()
  await canvasCatalog.getByRole('button', { name: '场景', exact: true }).click()
  await selection.waitFor()
  assert.equal(await canvasCatalog.getByText('已选择 1 项').first().count(), 1, '分类切换保留勾选')
  await canvasCatalog.getByRole('button', { name: '角色', exact: true }).click()
  await canvasCatalog.getByRole('button', { name: '公共资产', exact: true }).click()
  await canvasCatalog.getByText('测试主体', { exact: true }).waitFor()
  assert.equal(await canvasCatalog.getByRole('button', { name: '管理测试主体' }).count(), 0, '公共主体不显示管理菜单')
  await canvasCatalog.getByRole('button', { name: '我的资产', exact: true }).click()
  await canvasCatalog.getByRole('button', { name: '管理测试主体' }).waitFor()
  assert.equal(await selection.getAttribute('aria-pressed'), 'true', '切换资产范围保留勾选')
  await canvasCatalog.getByRole('button', { name: '加入会话', exact: true }).click()
  assert.equal(await chatEntities.getByText('测试主体', { exact: true }).count(), 1, '重复确认按主体 ID 去重')
  await chatEntities.getByRole('button', { name: '移除主体：测试主体' }).click()
  assert.equal(await chatEntities.count(), 0, '聊天区删除按钮移除主体标签')
  await entityButton.focus()
  await page.keyboard.press('Enter')
  assert.equal(await selection.getAttribute('aria-pressed'), 'false', '确认后弹窗仍从空选择开始')

  // 操作期间保持原列表，保存后直接在其中检查刷新结果，不重新打开入口。
  await canvasCatalog.getByRole('button', { name: '管理测试主体' }).press('Enter')
  await page.getByRole('menuitem', { name: '重命名' }).click()
  const renameDialog = page.getByRole('dialog', { name: '重命名主体' })
  const renameInput = renameDialog.getByRole('textbox', { name: /名称/ })
  assert.equal(await renameInput.inputValue(), '测试主体')
  assert.equal(await canvasCatalog.isVisible(), true, '重命名时保留主体列表')
  await renameInput.fill('   ')
  assert.equal(await renameDialog.getByRole('button', { name: '确认' }).isDisabled(), true)
  await renameInput.fill('  测试主体快速改名  ')
  await renameDialog.getByRole('button', { name: '确认' }).click()
  await renameDialog.waitFor({ state: 'hidden' })
  assert.deepEqual(updated, { entity_id: entity.entity_id, name: '测试主体快速改名' }, '重命名只提交 ID 和名称')

  await canvasCatalog.getByRole('button', { name: '管理测试主体快速改名' }).press('Enter')
  await page.getByRole('menuitem', { name: '编辑' }).click()
  const editDialog = page.getByRole('dialog', { name: '编辑主体' })
  await editDialog.waitFor()
  assert.equal(await canvasCatalog.isVisible(), true, '编辑时保留主体列表')
  assert.equal(await editDialog.getByRole('textbox', { name: /名称/ }).inputValue(), '测试主体快速改名')
  await editDialog.getByRole('textbox', { name: /名称/ }).fill('测试主体已改名')
  await editDialog.getByRole('textbox', { name: '描述' }).fill('更新后的描述')
  failNextUpdate = true
  await editDialog.getByRole('button', { name: '保存主体' }).click()
  await editDialog.getByRole('alert').filter({ hasText: '主体更新失败，请重试' }).waitFor()
  assert.equal(await editDialog.getByRole('textbox', { name: /名称/ }).inputValue(), '测试主体已改名', '更新失败保留输入以便重试')
  await editDialog.getByRole('button', { name: '保存主体' }).click()
  await editDialog.waitFor({ state: 'hidden' })
  assert.equal(updated?.entity_id, entity.entity_id)
  assert.equal(updated?.name, '测试主体已改名')
  assert.deepEqual(updated, { entity_id: entity.entity_id, name: '测试主体已改名', description: '更新后的描述' }, '普通编辑只提交变更字段，保留服务器上的提示词与图片')

  // 详情没有多视角时仍可编辑资料，不要求用户先调用 AI。
  omitMultiViews = true
  await canvasCatalog.getByRole('button', { name: '管理测试主体已改名' }).press('Enter')
  await page.getByRole('menuitem', { name: '编辑' }).click()
  await editDialog.getByRole('textbox', { name: '描述' }).fill('无参考图也能编辑')
  await editDialog.getByRole('button', { name: '保存主体' }).click()
  await editDialog.waitFor({ state: 'hidden' })
  assert.deepEqual(updated, { entity_id: entity.entity_id, description: '无参考图也能编辑' })
  await canvasCatalog.getByText('无参考图也能编辑', { exact: true }).waitFor()
  omitMultiViews = false

  // 重新进入空间页仍固定查询个人库，管理入口可用且不继承画布的范围状态。
  await page.goto(`${base}/spaces`)
  await spaceCatalog.getByText('测试主体已改名', { exact: true }).waitFor()
  assert.equal(spaceRequests.at(-1).scope, 'personal')
  assert.equal(await spaceCatalog.getByRole('button', { name: /^管理/ }).count(), 1)
  assert.equal(sessions, 0, '重新进入空间页不得新增会话')
  assert.deepEqual(unexpectedSelectionRequests, [])

  await page.goto(`${base}/studio?projectId=${project.id}&flowId=${flow.id}&sessionId=bound-chat-session`)
  // 成功提示可能覆盖右上角入口；用键盘重新打开并同时检查可访问操作。
  await entityButton.focus()
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: '管理测试主体已改名' }).waitFor()
  await page.getByRole('button', { name: '添加角色主体' }).click()
  const createDialog = page.getByRole('dialog', { name: '添加新主体' })
  await createDialog.waitFor()
  assert.equal(await canvasCatalog.isVisible(), true, '新建主体期间保留原列表')
  assert.equal(sessions, 0, '仅打开新建表单也不预先创建会话')
  await createDialog.getByRole('textbox', { name: /名称/ }).fill('新建测试主体')
  // 使用浏览器 Canvas 生成隔离图片，实际走文件选择、裁剪、上传和 AI 两步。
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 90
    canvas.height = 160
    canvas.getContext('2d').fillRect(0, 0, 90, 160)
    return canvas.toDataURL('image/png').split(',')[1]
  })
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), createDialog.getByRole('button', { name: '上传主图' }).click()])
  await chooser.setFiles({ name: 'main.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') })
  await page.getByRole('dialog', { name: '裁剪主体主图' }).getByRole('button', { name: '应用裁剪' }).click()
  await createDialog.getByText('AI 主体描述').waitFor()
  await createDialog.getByRole('button', { name: 'AI 生成' }).click()
  await createDialog.getByRole('img', { name: '生成参考图 1' }).waitFor()
  await Promise.all([
    page.waitForResponse((response) => new URL(response.url()).pathname === '/asset/v1/entity/canvas/page'
      && response.request().method() === 'POST'),
    createDialog.getByRole('button', { name: '保存主体' }).click(),
  ])
  await createDialog.waitFor({ state: 'hidden' })
  assert.equal(await canvasCatalog.isVisible(), true, '保存新主体后原列表保持打开并刷新')
  assert.equal(created?.source, 'upload')
  assert.ok(!('source_session_id' in created))
  assert.equal(created?.main_view.asset_id, 'asset-uploaded')
  assert.equal(created?.multi_views[0].asset_id, 'asset-generated')
  assert.equal(created?.prompt, 'AI 提示词')

  // 编辑仅更换主图时不提交旧多视角或空数组，由服务端按契约设置 stale。
  await canvasCatalog.getByRole('button', { name: '管理测试主体已改名' }).press('Enter')
  await page.getByRole('menuitem', { name: '编辑' }).click()
  await editDialog.getByRole('textbox', { name: /名称/ }).waitFor()
  const [replacementChooser] = await Promise.all([page.waitForEvent('filechooser'), editDialog.getByRole('button', { name: '上传主图' }).click()])
  await replacementChooser.setFiles({ name: 'replacement.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') })
  await page.getByRole('dialog', { name: '裁剪主体主图' }).getByRole('button', { name: '应用裁剪' }).click()
  await editDialog.getByText('AI 主体描述').waitFor()
  await editDialog.getByRole('button', { name: '保存主体' }).click()
  await editDialog.waitFor({ state: 'hidden' })
  assert.equal(updated?.main_view.asset_id, 'asset-uploaded')
  assert.ok(!('multi_views' in updated), '仅换主图不得重复提交旧多视角或空数组')
  assert.ok(!('name' in updated), '未修改的名称不得重复提交')

  // 新参考图仍须走原 AI 生成流程，生成完成后只整体替换多视角。
  await canvasCatalog.getByRole('button', { name: '管理测试主体已改名' }).press('Enter')
  await page.getByRole('menuitem', { name: '编辑' }).click()
  await editDialog.getByRole('textbox', { name: /名称/ }).waitFor()
  const [referenceChooser] = await Promise.all([page.waitForEvent('filechooser'), editDialog.getByRole('button', { name: '上传四视图/参考' }).click()])
  await referenceChooser.setFiles({ name: 'reference.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') })
  // 上传输入显示文件名列表，生成输出继续使用图片预览。
  await editDialog.getByRole('list', { name: '已上传参考图文件列表' }).waitFor()
  await editDialog.getByText('reference.png', { exact: true }).waitFor()
  assert.equal(await editDialog.getByRole('button', { name: '移除参考图：reference.png' }).count(), 1)
  assert.equal(await editDialog.getByRole('img', { name: '上传参考图' }).count(), 0)
  assert.equal(await editDialog.getByRole('button', { name: '保存主体' }).isDisabled(), true, '待生成参考图不得被编辑保存静默丢弃')
  await editDialog.getByRole('button', { name: 'AI 生成' }).click()
  await editDialog.getByRole('img', { name: '生成参考图 1' }).waitFor()
  await editDialog.getByRole('button', { name: '保存主体' }).click()
  await editDialog.waitFor({ state: 'hidden' })
  assert.equal(updated?.multi_views[0].asset_id, 'asset-generated')
  assert.deepEqual(Object.keys(updated).sort(), ['entity_id', 'multi_views'], '重新生成仅替换多视角字段')

  // 连续新建和编辑后，直接在保留的列表中勾选。
  await canvasCatalog.getByRole('button', { name: '选择测试主体已改名', exact: true }).click()
  const desktopFooter = await canvasCatalog.getByRole('toolbar', { name: 'Entity 批量操作' }).locator('..').boundingBox()
  assert.ok(Math.abs(desktopFooter.height - 57) <= 1, 'Entity 单行底栏与 Skill 底栏同高')
  assert.equal(await canvasCatalog.getByRole('toolbar', { name: 'Entity 批量操作' }).locator('..').evaluate(element => getComputedStyle(element).borderBottomLeftRadius), '10px', 'Entity 底部圆角与浮层一致')
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 })
    await page.waitForTimeout(150)
    const actionBounds = await canvasCatalog.getByRole('toolbar', { name: 'Entity 批量操作' }).boundingBox()
    const panelBounds = await canvasCatalog.boundingBox()
    const barFooterBounds = await canvasCatalog.getByRole('toolbar', { name: 'Entity 批量操作' }).locator('..').boundingBox()
    assert.ok(actionBounds && actionBounds.x >= 0 && actionBounds.x + actionBounds.width <= width && actionBounds.y + actionBounds.height <= 844, `窄屏底栏完整可见：${JSON.stringify({ width, actionBounds })}`)
    assert.ok(panelBounds && barFooterBounds && Math.abs(barFooterBounds.x - panelBounds.x) <= 1 && Math.abs(barFooterBounds.width - panelBounds.width) <= 1, 'Entity 底栏与浮层等宽')
    const leftActions = await canvasCatalog.getByRole('toolbar', { name: 'Entity 批量操作' }).locator(':scope > div').first().boundingBox()
    const rightActions = await canvasCatalog.getByRole('toolbar', { name: 'Entity 批量操作' }).locator(':scope > div').last().boundingBox()
    assert.ok(Math.abs(leftActions.x - barFooterBounds.x - 16) <= 2 && Math.abs(rightActions.x + rightActions.width - barFooterBounds.x - barFooterBounds.width + 16) <= 2, 'Entity 选择区靠左、操作按钮靠右')
    const list = canvasCatalog.locator('.overflow-y-auto')
    await list.evaluate(element => { element.scrollTop = element.scrollHeight })
    const footerBounds = await canvasCatalog.getByText('没有更多数据', { exact: true }).boundingBox()
    assert.ok(footerBounds && barFooterBounds && footerBounds.y + footerBounds.height <= barFooterBounds.y, '末页提示可滚动到底栏上方')
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  await canvasCatalog.getByRole('button', { name: '加入会话', exact: true }).click()
  await entityButton.focus()
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: '管理测试主体已改名' }).click()
  await page.getByRole('menuitem', { name: '删除' }).click()
  const deleteDialog = page.getByRole('alertdialog', { name: '删除主体' })
  failNextDelete = true
  await deleteDialog.getByRole('button', { name: '删除' }).click()
  await page.locator('[data-sonner-toast][data-type="error"]').filter({ hasText: '主体仍在库中，请重试' }).waitFor()
  assert.equal(await deleteDialog.isVisible(), true, '未实际出库时保留确认弹窗')
  await deleteDialog.getByRole('button', { name: '删除' }).click()
  await deleteDialog.waitFor({ state: 'hidden' })
  assert.equal(deleted, 2)
  assert.equal(await chatEntities.getByText('测试主体已改名', { exact: true }).count(), 0, '删除主体移除对应聊天标签')
  assert.equal(await canvasCatalog.getByRole('toolbar', { name: 'Entity 批量操作' }).count(), 0, '删除选中主体后操作条消失')
  assert.equal(await canvasCatalog.isVisible(), true, '删除后保留主体弹窗')
  assert.equal(sessions, 0, '列表、增删改查、上传及图片 AI 全程不得申请会话')
  assert.deepEqual(unexpectedSelectionRequests, [])
  await page.setViewportSize({ width: 390, height: 844 })
  await page.waitForTimeout(150)
  const catalogBounds = await canvasCatalog.boundingBox()
  assert.ok(catalogBounds && catalogBounds.x >= 0 && catalogBounds.x + catalogBounds.width <= 390, '窄屏主体列表不得超出视口')
  assert.equal(await canvasCatalog.getByRole('toolbar', { name: 'Entity 批量操作' }).count(), 0, '窄屏清空后操作条消失')
  assert.equal(await canvasCatalog.isVisible(), true, '窄屏主体弹窗保持打开')
  assert.deepEqual(errors, [])
  console.log('Entity 生产预览隔离冒烟通过：空间页和画布跨筛选保留选择、添加按钮可用且未点击时不创建节点、加入会话、管理接口及 390／320px 等宽底栏与末页提示。')
} finally {
  await browser.close()
}
