// 在生产预览中验证侧栏、菜单、创作档案响应式布局、工作区路由及画布按需加载。
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'
import { installAuthSmokeFixture } from './auth-smoke-fixture.mjs'

// 在生产预览验证路由，接口全部由独立测试上下文拦截，不触发真实生成。
const base = (process.env.WEB_BASE || 'http://127.0.0.1:8893/design').replace(/\/$/, '')
await mkdir('artifacts/archive-time', { recursive: true })
const workspaceMenu = JSON.parse(readFileSync(new URL('./fixtures/workspaceMenu.json', import.meta.url), 'utf8'))
const fixtureIcon = workspaceMenu.data.menu_tree[0].icon
// 独立浏览器夹具补一个有子页面的 page，核对整行只切换子菜单。
workspaceMenu.data.menu_tree.push({
  code: 'expand-check', type: 'page', name: '测试父页', path: '/expand-check',
  icon: fixtureIcon, hidden_entry: false, open_in_new_tab: false, allowed: true, actions: [],
  children: [{
    code: 'expand-check-child', type: 'page', name: '展开测试子页', path: '/design/spaces',
    icon: fixtureIcon, hidden_entry: false, open_in_new_tab: false, allowed: true, children: [], actions: [],
  }],
})
// 验证隐藏父级会遮住子级，以及只有隐藏子级的父页面不会变成链接。
workspaceMenu.data.menu_tree.push({
  code: 'hidden-parent', type: 'page', name: '隐藏父页', path: '/hidden-parent',
  icon: fixtureIcon, hidden_entry: true, open_in_new_tab: false, allowed: true, actions: [],
  children: [{ code: 'visible-child', type: 'page', name: '被遮住的子页', path: '/design/skills', icon: fixtureIcon, hidden_entry: false, open_in_new_tab: false, allowed: true, children: [], actions: [] }],
}, {
  code: 'visible-parent', type: 'page', name: '只有隐藏子页的父页', path: '/visible-parent',
  icon: fixtureIcon, hidden_entry: false, open_in_new_tab: false, allowed: true, actions: [],
  children: [{ code: 'hidden-child', type: 'page', name: '隐藏子页', path: '/design/skills', icon: fixtureIcon, hidden_entry: true, open_in_new_tab: false, allowed: true, children: [], actions: [] }],
})
// 远程菜单图片由隔离夹具提供内容，避免图标网络状态影响布局验证。
const menuIconUrls = new Set()
const pendingMenuIcons = [...workspaceMenu.data.menu_tree]
while (pendingMenuIcons.length > 0) {
  const node = pendingMenuIcons.pop()
  menuIconUrls.add(node.icon)
  pendingMenuIcons.push(...node.children)
}
const menuIconSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><rect width="20" height="20" fill="#4f9cbd"/></svg>'
const projects = ['甲', '乙'].map((name, index) => ({
  id: `route-check-${index}`, name: `路由验证项目${name}`,
  createdAt: '2026-10-15T00:00:00Z', updatedAt: '2026-10-15T00:00:00Z',
}))
const archiveImage = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="90"><rect width="160" height="90" fill="#4f9cbd"/></svg>')}`
const archiveAudio = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='
const archiveVideo = 'data:video/mp4;base64,AAAA'
const archiveAssets = [
  { assetId: 'archive-image-1', fileType: 'IMAGE', publicUrl: archiveImage },
  { assetId: 'archive-image-2', fileType: 'IMAGE', publicUrl: archiveImage },
  { assetId: 'archive-audio-1', fileType: 'AUDIO', publicUrl: archiveAudio },
  { assetId: 'archive-video-1', fileType: 'VIDEO', publicUrl: archiveVideo },
  ...Array.from({ length: 4 }, (_, index) => ({ assetId: `archive-layout-image-${index + 1}`, fileType: 'IMAGE', publicUrl: archiveImage })),
].map(({ publicUrl, ...asset }) => ({ ...asset,
  mediaDetail: { storageProvider: 'URL', bucketName: 'fixture', filePath: asset.assetId, publicUrl, thumbnailUrl: asset.fileType === 'VIDEO' ? archiveImage : null },
  createdAt: '2026-11-13T00:00:00Z', updatedAt: '2026-11-14T00:00:00Z',
}))
const flows = projects.map(project => ({
  id: `flow-${project.id}`, name: project.name, projectId: project.id,
  ownerType: 'project', ownerId: project.id,
  createdAt: project.createdAt, updatedAt: project.updatedAt,
  data: {
    format: 'canvas-graph', version: 1, graphId: `flow-${project.id}`, revision: 0,
    name: project.name, maxGroupDepth: 1, viewport: { x: 0, y: 0, zoom: 1 },
    creationOptions: [], canvasActions: [],
    nodes: [{
      id: `text-${project.id}`, nodeType: 'task', kind: 'text', name: project.name, groupId: null,
      position: { x: 400, y: 250 }, size: { width: 240, height: 180 },
      status: { state: 'idle', progress: 0, runId: null, error: null },
      ports: [], connections: { incoming: [], outgoing: [] }, inputs: {},
      content: { selectedResultId: null, results: [] },
      ui: { editor: [], action: [] },
    }],
  },
}))
const browser = await chromium.launch({ headless: true, channel: 'msedge' })
let releaseCanvas = () => {}
try {
  const context = await browser.newContext()
  const errors = []
  const failedAssets = []
  let saves = 0
  let reads = 0
  let delayCanvas = false
  let canvasRequests = 0
  const archiveAssetRequests = []
  const gate = new Promise(resolve => { releaseCanvas = resolve })
  context.on('page', page => {
    page.on('pageerror', error => { errors.push(error.message); console.error('页面异常：', error.message) })
    page.on('console', message => {
      if (message.type() === 'error') console.error('浏览器错误：', message.text())
      if (message.type() === 'error' && message.text().includes('Unhandled render error')) errors.push(message.text())
    })
    page.on('response', response => {
      if (response.url().includes('/assets/') && !response.ok()) failedAssets.push(response.url())
    })
  })
  await context.route('**/*', async route => {
    const url = new URL(route.request().url())
    if (menuIconUrls.has(url.href)) return route.fulfill({ contentType: 'image/svg+xml', body: menuIconSvg })
    if (url.origin !== new URL(base).origin) return route.abort()
    if (/\/CanvasApp-[^/]+\.js$/.test(url.pathname)) {
      canvasRequests++
      if (delayCanvas) await gate
    }
    // 空间页默认加载 Entity，空列表末页按真实响应返回 null 游标。
    if (url.pathname === '/asset/v1/entity/canvas/page') return route.fulfill({ json: { code: 200, message: '请求成功', data: {
      items: [], next_cursor: null, has_more: false, total: 0,
    } } })
    if (url.pathname === '/asset/v1/projects/page') return route.fulfill({ json: { code: 200, message: '请求成功', data: { items: projects, nextCursor: null } } })
    if (url.pathname === '/asset/v1/page') {
      const request = route.request()
      const body = request.postDataJSON()
      assert.equal(request.method(), 'POST')
      assert.equal(url.search, '')
      assert.equal(body.size, 18)
      assert.ok(['asc', 'desc'].includes(body.sortOrder))
      assert.deepEqual(Object.keys(body).sort(), ['size', 'sortOrder', ...(body.offset ? ['offset'] : []), ...(body.fileType ? ['fileType'] : []),
        ...(body.startTime ? ['startTime'] : []), ...(body.endTime ? ['endTime'] : [])].sort())
      assert.equal(request.headers()['x-menu-path'], new URL(request.frame().url()).pathname)
      assert.equal(request.headers().authorization, 'Bearer smoke-token')
      archiveAssetRequests.push(body)
      const matching = archiveAssets.filter(asset => (!body.fileType || body.fileType.includes(asset.fileType))
        && (!body.startTime || asset.createdAt.slice(0, 10) >= body.startTime)
        && (!body.endTime || asset.createdAt.slice(0, 10) <= body.endTime))
      // 升序夹具反转响应，检查前端忠实展示服务端顺序；不模拟真实 Mongo 排序。
      if (body.sortOrder === 'asc') matching.reverse()
      const offset = body.offset ? matching.findIndex(asset => asset.assetId === body.offset) + 1 : 0
      // 隔离夹具每页返回两条以覆盖游标，布局检查继续加载至六张图片。
      const items = matching.slice(offset, offset + 2)
      return route.fulfill({ json: { code: 200, message: '请求成功', data: {
        items, nextOffset: offset + 2 < matching.length ? items.at(-1).assetId : null,
      } } })
    }
    // 未覆盖的业务协议明确失败，防止旧路由夹具穿透本机预览代理访问真实后端。
    if (/^\/(asset|agent-api|imagestudio|sb-server)\//.test(url.pathname)) return route.fulfill({ status: 503, json: { message: '此业务接口尚无路由测试夹具' } })
    if (!url.pathname.startsWith('/api/')) return route.continue()
    // 项目详情提供真实归属结构，空会话目录不触发额外创建。
    const project = projects.find(item => url.pathname === `/api/projects/${item.id}`)
    if (project) return route.fulfill({ json: { ...project, canvases: flows.filter(flow => flow.projectId === project.id).map(flow => ({ id: flow.id, sessions: [{ id: 'bound-session' }] })) } })
    if (url.pathname === '/api/flows' && route.request().method() === 'POST') {
      saves++
      const body = route.request().postDataJSON()
      const flow = flows.find(item => item.id === body.id)
      assert.ok(flow, '保存必须沿用当前画布标识')
      flow.data = body.data
      return route.fulfill({ json: flow })
    }
    if (url.pathname === '/api/flows') {
      return route.fulfill({ json: flows.filter(flow => flow.projectId === url.searchParams.get('projectId')) })
    }
    const flow = flows.find(item => url.pathname === `/api/flows/${item.id}`)
    if (flow) { reads++; return route.fulfill({ json: flow }) }
    return route.fulfill({ json: [] })
  })
  const page = await context.newPage()
  // 在浏览器内构造本地日期，避免运行脚本的 Node 时区影响筛选基准。
  await page.clock.setFixedTime(await page.evaluate(() => new Date(2026, 10, 13, 12).getTime()))
  await installAuthSmokeFixture(page, workspaceMenu)
  page.setDefaultTimeout(15000)
  for (const path of ['/', '/projects', '/spaces', '/skills']) {
    await page.goto(`${base}${path}`)
    console.log('检查入口：', path)
    await page.getByRole('navigation', { name: '主导航' }).waitFor()
    if (path === '/skills') assert.equal(await page.getByRole('button', { name: '展开只有隐藏子页的父页子菜单' }).getAttribute('aria-expanded'), 'false', '隐藏后代不触发父级自动展开')
    const label = { '/': '首页', '/projects': '项目', '/spaces': '我的空间', '/skills': 'Skill库' }[path]
    assert.equal(await page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: label, exact: true }).getAttribute('aria-current'), 'page', `${path} 应标记当前菜单项`)
    if (path === '/spaces' || path === '/skills') await page.getByRole('heading', { name: label, exact: true }).waitFor()
    // 等待已开始的资源完成，检测自动预加载是否错误带入画布包。
    await page.waitForLoadState('networkidle')
    assert.equal(canvasRequests, 0, `${path} 不应请求画布工作区包`)
  }
  await page.goto(`${base}/assets`)
  await page.getByRole('heading', { name: '页面不存在' }).waitFor()
  assert.equal(new URL(page.url()).pathname, '/design/404', '旧资产页面应进入 404')
  await page.goto(`${base}/projects`)
  assert.equal(new URL(await page.getByRole('link', { name: 'design 工作区' }).getAttribute('href'), base).pathname, '/design/')
  assert.equal(await page.locator('aside[data-collapsed]').getByRole('button', { name: '新建项目' }).count(), 0, '侧栏不应显示新建项目按钮')
  await page.getByRole('button', { name: '用户菜单' }).waitFor()
  const navigation = page.getByRole('navigation', { name: '主导航' })
  assert.equal(await navigation.getByRole('link', { name: '项目', exact: true }).locator('img').getAttribute('src'), workspaceMenu.data.menu_tree.find(item => item.code === 'projects').icon, '项目菜单使用接口图标地址')
  assert.equal(await navigation.getByRole('link', { name: '工作台', exact: true }).count(), 0, '工作台只隐藏菜单入口')
  const toolsToggle = navigation.getByRole('button', { name: '展开AI工具子菜单' })
  assert.equal(await navigation.getByRole('link', { name: '多图参考', exact: true }).count(), 0, '目录初始收起')
  await toolsToggle.focus()
  await page.keyboard.press('Enter')
  assert.equal(await navigation.getByRole('button', { name: '收起AI工具子菜单' }).getAttribute('aria-expanded'), 'true', '键盘可展开目录')
  await navigation.getByRole('button', { name: '展开图片生成子菜单' }).click()
  const imagePage = workspaceMenu.data.menu_tree.find(item => item.code === 'other').children[0].children[0]
  assert.equal(await navigation.getByRole('link', { name: '多图参考', exact: true }).getAttribute('href'), imagePage.path, '其他产品页面保持接口根路径')
  assert.equal(await navigation.getByRole('link', { name: '多图参考', exact: true }).getAttribute('target'), '_blank', '接口新页签字段生效')
  await navigation.getByRole('button', { name: '展开图片修改子菜单' }).click()
  assert.equal(await navigation.getByRole('link', { name: '多图参考', exact: true }).count(), 1, '同级目录独立展开')
  // 鼠标离开后，展开的折叠按钮不应保留默认灰底。
  await page.mouse.move(600, 200)
  const branchBackgrounds = await navigation.locator('button[data-slot="collapsible-trigger"]').evaluateAll(buttons => buttons
    .filter(button => button.getClientRects().length > 0)
    .map(button => getComputedStyle(button).backgroundColor))
  assert.ok(branchBackgrounds.length > 0 && branchBackgrounds.every(color => color === 'rgba(0, 0, 0, 0)'), '折叠按钮默认与展开态均无背景色')
  await navigation.getByRole('button', { name: '收起AI工具子菜单' }).click()
  assert.equal(await navigation.getByRole('link', { name: '多图参考', exact: true }).count(), 0, '收起父目录隐藏后代链接')
  await navigation.getByRole('button', { name: '展开AI工具子菜单' }).click()
  assert.equal(await navigation.getByRole('link', { name: '多图参考', exact: true }).count(), 1, '重新展开保留子目录状态')
  const beforeToggleUrl = page.url()
  await navigation.getByRole('button', { name: '展开测试父页子菜单' }).click()
  assert.equal(page.url(), beforeToggleUrl, '有子页面的 page 点击整行只展开')
  assert.equal(await navigation.getByRole('link', { name: '测试父页', exact: true }).count(), 0, '有子页面的 page 不输出导航链接')
  assert.equal(await navigation.getByRole('link', { name: '展开测试子页', exact: true }).count(), 1)
  assert.equal(await navigation.getByText('隐藏父页', { exact: true }).count(), 0, '隐藏父级不显示侧栏入口')
  assert.equal(await navigation.getByText('被遮住的子页', { exact: true }).count(), 0, '隐藏父级遮住可见子级')
  assert.equal(await navigation.getByRole('link', { name: '只有隐藏子页的父页', exact: true }).count(), 0, '有 children 的页面不退化为链接')
  await navigation.getByRole('button', { name: '展开只有隐藏子页的父页子菜单' }).click()
  assert.equal(await navigation.getByText('隐藏子页', { exact: true }).count(), 0, '隐藏子级不显示')
  await navigation.getByRole('button', { name: '收起测试父页子菜单' }).click()
  await navigation.getByRole('link', { name: '我的空间', exact: true }).click()
  assert.equal(await navigation.getByRole('button', { name: '收起测试父页子菜单' }).getAttribute('aria-expanded'), 'true', '路由进入后代时自动展开祖先')
  await navigation.getByRole('link', { name: '项目', exact: true }).click()
  assert.equal(await navigation.getByRole('link', { name: '资产', exact: true }).count(), 0, '侧栏不再显示资产页面')
  // 桌面收起状态应即时影响侧栏和内容区，刷新后仍保留图标入口的操作能力。
  const sidebar = page.locator('aside[data-collapsed]')
  assert.equal(await sidebar.getAttribute('data-collapsed'), 'false', '首次进入默认展开侧栏')
  assert.equal(await sidebar.evaluate(element => Math.round(element.getBoundingClientRect().width)), 240)
  await page.getByRole('button', { name: '收起侧边栏' }).click()
  assert.equal(await sidebar.getAttribute('data-collapsed'), 'true')
  assert.equal(await sidebar.evaluate(element => Math.round(element.getBoundingClientRect().width)), 64)
  await navigation.getByRole('button', { name: '收起AI工具子菜单' }).click()
  assert.equal(await navigation.getByRole('link', { name: '多图参考', exact: true }).count(), 0, '图标态仍可收起目录')
  await navigation.getByRole('button', { name: '展开AI工具子菜单' }).click()
  assert.equal(await page.locator('main.workspace-home__main').evaluate(element => Math.round(parseFloat(getComputedStyle(element).marginLeft))), 64)
  assert.equal(await page.evaluate(() => localStorage.getItem('workspace_sidebar_collapsed')), '1')
  for (const label of [
    page.getByRole('link', { name: 'design 工作区' }).locator('span'),
    navigation.getByRole('link', { name: '项目', exact: true }).locator('span'),
    page.getByRole('button', { name: '用户菜单' }).locator('span'),
  ]) {
    assert.equal(await label.evaluate(element => getComputedStyle(element).position), 'absolute', '桌面收起时文字应仅供辅助技术读取')
  }
  // 链接沿用 Button 的 transition-all，等待缩进动画结束后核对最终位置。
  await page.waitForFunction(() => getComputedStyle(document.querySelector('aside[data-collapsed="true"] nav a')).paddingInlineStart === '0px')
  assert.equal(await navigation.getByRole('link', { name: '项目', exact: true }).evaluate(element => getComputedStyle(element).paddingInlineStart), '0px', '收起时取消菜单缩进')
  assert.equal(await navigation.getByRole('link', { name: '项目', exact: true }).evaluate(element => getComputedStyle(element).justifyContent), 'center', '收起时居中菜单图标')
  // 用实际几何位置核对图标，避免仅凭 flex 对齐属性漏掉单侧内边距。
  const menuIconGaps = await navigation.locator('a').evaluateAll(links => links.map(link => {
    const button = link.getBoundingClientRect()
    const icon = link.querySelector('img, svg').getBoundingClientRect()
    return Math.abs((button.left + button.right - icon.left - icon.right) / 2)
  }))
  assert.ok(menuIconGaps.length > 0 && menuIconGaps.every(gap => gap <= 1), '收起时每个菜单图标位于自身按钮中心')
  const expandButton = page.getByRole('button', { name: '展开侧边栏' })
  assert.equal(await expandButton.evaluate(element => Math.round(element.getBoundingClientRect().width)), 40, '圆形按钮保持可点击热区')
  assert.equal(await expandButton.evaluate(element => getComputedStyle(element).borderTopWidth), '0px', '切换按钮不绘制边框')
  assert.equal(await expandButton.locator('span').evaluate(element => Math.round(element.getBoundingClientRect().width)), 28, '切换按钮圆形外观小于点击热区')
  assert.notEqual(await expandButton.locator('span').evaluate(element => getComputedStyle(element).boxShadow), 'none', '切换按钮使用下方阴影')
  // 收起态的功能入口由 shadcn Hint 提示，用户信息继续使用自身菜单。
  for (const [target, label] of [
    [page.getByRole('link', { name: 'design 工作区' }), 'design 工作区'],
    [navigation.getByRole('link', { name: '项目', exact: true }), '项目'],
    [expandButton, '展开侧边栏'],
  ]) {
    await target.hover()
    const hint = page.locator('[data-slot="tooltip-content"]').filter({ hasText: label })
    await hint.waitFor({ state: 'visible' })
    assert.equal(await hint.evaluate(element => getComputedStyle(element).pointerEvents), 'none', '名称提示不遮挡其他按钮')
  }
  await page.mouse.move(600, 200)
  await page.reload()
  await page.getByRole('navigation', { name: '主导航' }).waitFor()
  assert.equal(await sidebar.getAttribute('data-collapsed'), 'true', '刷新后保留收起状态')
  // 用 DOM 标记确认工作区子路由切换时侧栏和 main 均未重新挂载。
  await sidebar.evaluate(element => { element.dataset.smokeInstance = 'same' })
  const workspaceMain = page.locator('main.workspace-home__main')
  await workspaceMain.evaluate(element => { element.dataset.smokeInstance = 'same' })
  await page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '首页', exact: true }).click()
  assert.equal(new URL(page.url()).pathname, '/design/', '收起后图标仍可导航')
  assert.equal(await sidebar.getAttribute('data-smoke-instance'), 'same', '切换首页后侧栏保持挂载')
  assert.equal(await workspaceMain.getAttribute('data-smoke-instance'), 'same', '切换首页后 main 保持挂载')
  await page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '我的空间', exact: true }).click()
  assert.equal(new URL(page.url()).pathname, '/design/spaces', '我的空间菜单应在当前页签导航')
  const spaceAssetRequestStart = archiveAssetRequests.length
  await page.getByRole('tab', { name: '创作档案' }).click()
  await page.locator('.space-archive .archive-gallery').waitFor()
  await page.locator('.space-archive .asset-center-panel-card-image').first().waitFor()
  assert.equal(await page.locator('.space-archive .asset-center-panel-card-image').count(), 2)
  assert.ok(archiveAssetRequests.length > spaceAssetRequestStart, '空间页应请求服务端资产')
  assert.deepEqual(archiveAssetRequests[spaceAssetRequestStart], { size: 18, sortOrder: 'desc' }, '空间页首屏发送每页数量和默认排序')
  assert.ok((await page.locator('.space-archive .asset-center-panel-card-label').first().textContent()).includes('2026-11-13'), '日期使用 createdAt 而非 updatedAt')
  assert.equal(await page.locator('.space-archive .asset-center-panel-card-image').first().getAttribute('draggable'), 'false', '空间页图片不可拖拽')
  assert.equal(await page.locator('.space-archive .asset-center-panel-card-add').count(), 0, '空间页图片没有画布添加按钮')
  await page.getByRole('button', { name: '加载更多' }).click()
  await page.locator('.space-archive audio[controls]').waitFor()
  assert.deepEqual(archiveAssetRequests.at(-1), { size: 18, sortOrder: 'desc', offset: 'archive-image-2' }, '翻页原样使用 nextOffset')
  assert.equal(await page.locator('.space-archive .asset-center-panel-card-label-text').count(), 0, '创作档案不展示名称')
  assert.equal(await page.getByRole('navigation', { name: '创作档案类型' }).getByRole('button', { name: '文本' }).count(), 0, '新协议只展示媒体分类')
  await page.getByRole('navigation', { name: '创作档案类型' }).getByRole('button', { name: '音频' }).click()
  await page.locator('.space-archive audio[controls]').waitFor()
  assert.equal(await page.locator('.space-archive audio[controls]').count(), 1)
  assert.deepEqual(archiveAssetRequests.at(-1), { size: 18, sortOrder: 'desc', fileType: ['AUDIO'] })
  assert.equal(await page.locator('.space-archive .asset-center-panel-card-image').count(), 0)
  for (const [label, dates] of [
    ['今天', { startTime: '2026-11-13', endTime: '2026-11-13' }],
    ['近三天', { startTime: '2026-11-11', endTime: '2026-11-13' }],
    ['更早', { endTime: '2026-11-10' }], ['全部时间', {}],
  ]) {
    await page.getByRole('button', { name: '创作档案时间' }).click()
    const applied = page.waitForResponse(response => new URL(response.url()).pathname === '/asset/v1/page')
    await page.getByRole('menuitemradio', { name: label, exact: true }).click()
    await applied
    await page.waitForFunction(expected => document.querySelector('[aria-label="创作档案时间"]')?.textContent.includes(expected), label)
    assert.deepEqual(archiveAssetRequests.at(-1), { size: 18, sortOrder: 'desc', fileType: ['AUDIO'], ...dates })
    if (label === '更早') await page.getByText('暂无创作档案', { exact: true }).waitFor()
  }
  await page.getByRole('navigation', { name: '创作档案类型' }).getByRole('button', { name: '图片' }).click()
  await page.locator('.space-archive .asset-center-panel-card-image').nth(1).waitFor()
  // 切换排序重置首屏，再检查升序续页条件；同项重选不得重复请求。
  const sortFilter = page.getByRole('button', { name: '创作档案排序' })
  await sortFilter.click()
  assert.equal(await page.getByRole('menuitemradio', { name: '最近生成', exact: true }).getAttribute('aria-checked'), 'true')
  let sorted = page.waitForResponse(response => new URL(response.url()).pathname === '/asset/v1/page')
  await page.getByRole('menuitemradio', { name: '最早生成', exact: true }).click()
  await sorted
  assert.deepEqual(archiveAssetRequests.at(-1), { size: 18, sortOrder: 'asc', fileType: ['IMAGE'] })
  await page.locator('.space-archive .asset-center-panel-card-image').nth(1).waitFor()
  sorted = page.waitForResponse(response => new URL(response.url()).pathname === '/asset/v1/page')
  await page.getByRole('button', { name: '加载更多' }).click()
  await sorted
  assert.deepEqual(archiveAssetRequests.at(-1), { size: 18, sortOrder: 'asc', fileType: ['IMAGE'], offset: 'archive-layout-image-3' })
  await page.waitForFunction(() => document.querySelectorAll('.space-archive .asset-center-panel-card-image').length === 4)
  const beforeReselect = archiveAssetRequests.length
  await sortFilter.click()
  await page.getByRole('menuitemradio', { name: '最早生成', exact: true }).click()
  await page.getByRole('menu').waitFor({ state: 'hidden' })
  assert.equal(archiveAssetRequests.length, beforeReselect)
  await sortFilter.focus()
  await sortFilter.press('Enter')
  sorted = page.waitForResponse(response => new URL(response.url()).pathname === '/asset/v1/page')
  await page.getByRole('menuitemradio', { name: '最近生成', exact: true }).focus()
  await page.keyboard.press('Enter')
  await sorted
  await page.waitForFunction(() => document.querySelectorAll('.space-archive .asset-center-panel-card-image').length === 2)
  assert.deepEqual(archiveAssetRequests.at(-1), { size: 18, sortOrder: 'desc', fileType: ['IMAGE'] })
  for (const count of [4, 6]) {
    await page.getByRole('button', { name: '加载更多' }).click()
    await page.waitForFunction(expected => document.querySelectorAll('.space-archive .asset-center-panel-card-image').length === expected, count)
  }
  for (const [width, columns] of [[1440, 6], [1024, 4], [768, 3], [390, 2], [320, 2]]) {
    await page.setViewportSize({ width, height: 900 })
    const layout = await page.locator('.space-archive .asset-center-panel-grid').evaluate(grid => {
      const media = grid.querySelector('.asset-center-panel-card-media').getBoundingClientRect()
      return { columns: getComputedStyle(grid).gridTemplateColumns.split(/\s+/).length,
        aspect: media.width / media.height, overflow: grid.scrollWidth - grid.clientWidth }
    })
    assert.equal(layout.columns, columns, `${width}px 使用对应的响应式列数`)
    assert.ok(Math.abs(layout.aspect - 3 / 4) < 0.01, '空间页媒体使用3:4竖版画幅')
    assert.ok(layout.overflow <= 1, '卡片网格没有横向溢出')
    const sortBounds = await sortFilter.boundingBox()
    assert.ok(sortBounds.x >= 0 && sortBounds.x + sortBounds.width <= width, '排序筛选保持在视口内')
    const timeBounds = await page.getByRole('button', { name: '创作档案时间' }).boundingBox()
    assert.ok(timeBounds.x >= 0 && timeBounds.x + timeBounds.width <= width, '时间筛选保持在视口内')
    await page.screenshot({ path: `artifacts/archive-time/space-${width}.png` })
    await page.locator('.space-archive').screenshot({ path: `artifacts/archive-time/space-grid-${width}.png` })
    await page.getByRole('button', { name: '创作档案时间' }).click()
    const selectedTime = page.getByRole('menuitemradio', { name: '全部时间', exact: true })
    assert.equal(await selectedTime.getAttribute('aria-checked'), 'true', '菜单标记当前时间')
    // 入场动画会临时缩放弹层，结束后再测量最终布局宽度。
    await page.getByRole('menu').evaluate(async menu => { await Promise.allSettled(menu.getAnimations().map(animation => animation.finished)) })
    const menuBounds = await page.getByRole('menu').boundingBox()
    assert.ok(Math.abs(menuBounds.width - timeBounds.width) < 1, '时间菜单与触发按钮等宽：' + menuBounds.width + '/' + timeBounds.width)
    await page.screenshot({ path: `artifacts/archive-time/space-menu-${width}.png`, animations: 'disabled' })
    await page.getByRole('menu').screenshot({ path: `artifacts/archive-time/menu-${width}.png`, animations: 'disabled' })
    await selectedTime.press('Escape')
    await page.getByRole('menu').waitFor({ state: 'hidden' })
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.getByRole('navigation', { name: '创作档案类型' }).getByRole('button', { name: '视频' }).click()
  await page.locator('.space-archive video').waitFor()
  assert.equal(await page.locator('.space-archive video').getAttribute('draggable'), 'false', '空间页视频不可拖拽')
  assert.equal(await sidebar.getAttribute('data-smoke-instance'), 'same', '切换空间页后侧栏保持挂载')
  assert.equal(await workspaceMain.getAttribute('data-smoke-instance'), 'same', '切换空间页后 main 保持挂载')
  await page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '项目', exact: true }).click()
  assert.equal(await sidebar.getAttribute('data-smoke-instance'), 'same', '切换项目页后侧栏保持挂载')
  assert.equal(await workspaceMain.getAttribute('data-smoke-instance'), 'same', '切换项目页后 main 保持挂载')
  assert.equal(await sidebar.getAttribute('data-collapsed'), 'true', '切换页面后保留收起状态')
  await page.getByRole('button', { name: /开始创作/ }).click()
  await page.getByRole('dialog').waitFor()
  await page.keyboard.press('Escape')
  await page.getByRole('dialog').waitFor({ state: 'hidden' })
  await page.getByRole('button', { name: '用户菜单' }).click()
  await page.getByRole('menuitem', { name: '修改密码' }).waitFor()
  // 悬停菜单会跟随指针重新打开，离开触发器后再验证其他侧栏操作。
  await page.mouse.move(600, 200)
  await page.keyboard.press('Escape')
  await page.getByRole('menuitem', { name: '修改密码' }).waitFor({ state: 'hidden' })
  await page.waitForFunction(() => getComputedStyle(document.body).pointerEvents !== 'none')
  await page.setViewportSize({ width: 390, height: 844 })
  assert.equal(await page.getByRole('button', { name: '展开侧边栏' }).isVisible(), false, '窄屏不显示切换按钮')
  assert.notEqual(await page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '项目', exact: true }).locator('span').evaluate(element => getComputedStyle(element).position), 'absolute', '窄屏保留菜单文字')
  await page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '项目', exact: true }).hover()
  assert.equal(await page.locator('[data-slot="tooltip-content"]').filter({ hasText: '项目' }).isVisible(), false, '窄屏不重复展示名称提示')
  const mobileNav = await page.getByRole('navigation', { name: '主导航' })
    .evaluate(element => ({ content: element.scrollWidth, visible: element.clientWidth }))
  assert.ok(mobileNav.content <= mobileNav.visible + 1, '窄屏菜单不应横向溢出')
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.getByRole('button', { name: '展开侧边栏' }).click()
  assert.equal(await sidebar.getAttribute('data-collapsed'), 'false')
  assert.equal(await page.locator('main.workspace-home__main').evaluate(element => Math.round(parseFloat(getComputedStyle(element).marginLeft))), 240)
  assert.equal(await page.evaluate(() => localStorage.getItem('workspace_sidebar_collapsed')), '0')
  await page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '项目', exact: true }).hover()
  assert.equal(await page.locator('[data-slot="tooltip-content"]').filter({ hasText: '项目' }).count(), 0, '展开态不挂载收起提示')
  await page.goto(`${base}/unknown-page`)
  await page.getByRole('heading', { name: '页面不存在' }).waitFor()
  await page.getByRole('link', { name: '返回工作区' }).click()
  assert.equal(new URL(page.url()).pathname, '/design/')
  await page.goto(`${base}/`)
  await page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name: '项目', exact: true }).click()
  assert.equal(new URL(page.url()).pathname, '/design/projects')
  await page.goBack()
  assert.equal(new URL(page.url()).pathname, '/design/')
  await page.goto(`${base}/projects`)
  await page.locator('.tc-pm__project-link').first().waitFor()
  await page.evaluate(() => { window.__routeLoadingDocument = true })
  delayCanvas = true
  const projectUrl = await page.locator('.tc-pm__project-link').filter({ hasText: projects[0].name }).getAttribute('href')
  assert.equal(new URL(projectUrl, base).pathname, `/design/projects/${projects[0].id}`)
  await page.locator('.tc-pm__project-link').filter({ hasText: projects[0].name }).click()
  await page.getByRole('status').filter({ hasText: '正在进入画布' }).waitFor()
  console.log('通过延迟加载提示')
  assert.equal(await page.evaluate(() => window.__routeLoadingDocument), true, '路由支持 SPA 导航')
  assert.equal(await page.locator('.react-flow').count(), 0)
  releaseCanvas()
  const assertCanvas = async project => {
    await page.getByRole('toolbar', { name: '画布导航' }).getByRole('button', { name: project.name }).waitFor()
    await page.locator(`[data-id="text-${project.id}"] .tc-task-node__text-preview`).waitFor()
    await page.waitForFunction(() => typeof window.silentSaveProject === 'function')
    assert.equal(new URL(page.url()).searchParams.get('projectId'), project.id)
    await page.locator('.tc-ai-chat__card').waitFor()
  }
  await assertCanvas(projects[0])
  console.log('通过画布首次加载')
  assert.ok(canvasRequests > 0)
  const canvasAssetRequestStart = archiveAssetRequests.length
  await page.getByRole('toolbar', { name: '画布导航' }).getByRole('button', { name: '创作档案' }).click()
  await page.locator('.canvas-side-assets').waitFor()
  assert.equal(await page.locator('.canvas-side-assets').getByRole('button', { name: '当前画布', exact: true }).count(), 0, '画布浮层不再切换资产来源')
  await page.locator('.canvas-side-assets').getByRole('heading', { name: '创作档案' }).waitFor()
  await page.locator('.canvas-side-assets .asset-center-panel-card-image').first().waitFor()
  assert.ok(archiveAssetRequests.length > canvasAssetRequestStart, '画布创作档案应请求服务端资产')
  assert.deepEqual(archiveAssetRequests[canvasAssetRequestStart], { size: 18, sortOrder: 'desc' }, '画布创作档案首屏发送每页数量和默认排序')
  assert.equal(await page.locator('.canvas-side-assets .asset-center-panel-card-image').first().getAttribute('draggable'), 'false', '画布浮层图片不可拖拽')
  assert.equal(await page.locator('.canvas-side-assets .asset-center-panel-card-add').count(), 0, '画布浮层移除单项添加按钮')
  await page.locator('.canvas-side-assets').getByRole('button', { name: '音频' }).click()
  await page.locator('.canvas-side-assets audio[controls]').waitFor()
  assert.equal(await page.locator('.canvas-side-assets').getByRole('button', { name: '文本' }).count(), 0, '画布浮层也隐藏文本筛选')
  const nodeCount = await page.locator('.react-flow__node').count()
  await page.locator('.canvas-side-assets').getByRole('button', { name: '选择创作档案' }).first().click()
  await expect(page.locator('.canvas-side-assets').getByRole('button', { name: '添加到画布', exact: true })).toBeDisabled()
  assert.equal(await page.locator('.react-flow__node').count(), nodeCount, '勾选不创建节点')
  await page.locator('.canvas-side-assets').getByRole('button', { name: '视频' }).click()
  await page.locator('.canvas-side-assets video').waitFor()
  assert.equal(await page.locator('.canvas-side-assets video').getAttribute('draggable'), 'false', '画布浮层视频不可拖拽')
  await page.getByRole('button', { name: '关闭创作档案' }).click()
  const editorPreview = page.locator(`[data-id="text-${projects[0].id}"] .tc-task-node__text-preview`)
  await editorPreview.dblclick()
  const editor = page.locator('.tiptap[contenteditable=true]')
  await editor.waitFor()
  await editor.fill('懒加载后的文本编辑与保存')
  await page.getByRole('toolbar', { name: '画布导航' }).getByRole('button', { name: projects[0].name }).click()
  const previousSaves = saves
  await page.evaluate(() => window.silentSaveProject())
  assert.ok(saves > previousSaves)
  assert.ok(JSON.stringify(flows[0].data).includes('懒加载后的文本编辑与保存'))
  const previousReads = reads
  // 删除手动刷新入口，保存后的恢复通过正常浏览器重载验证。
  assert.equal(await page.getByRole('button', { name: '刷新画布', exact: true }).count(), 0)
  await page.reload()
  await assertCanvas(projects[0])
  assert.ok(reads > previousReads)
  console.log('通过文本保存与浏览器重载；无手动刷新入口')
  assert.ok((await page.locator('.tc-task-node__text-preview').textContent()).includes('懒加载后的文本编辑与保存'))
  await page.getByRole('toolbar', { name: '画布导航' }).getByRole('button', { name: '首页', exact: true }).click()
  await page.getByRole('navigation', { name: '主导航' }).waitFor()
  assert.equal(await page.evaluate(() => typeof window.silentSaveProject), 'undefined', '离开画布清理保存入口')
  await page.getByRole('navigation', { name: '主导航' }).locator('a[href="/design/projects"]').click()
  console.log('检查项目切换')
  await page.locator('.tc-pm__project-link').filter({ hasText: projects[1].name }).click()
  await assertCanvas(projects[1])
  for (const path of [`/projects/${projects[0].id}`, `/studio?projectId=${projects[0].id}`, `/studio/nested?projectId=${projects[0].id}`, `/oauth/github?projectId=${projects[0].id}`]) {
    console.log('检查画布入口：', path)
    await page.goto(`${base}${path}`)
    await assertCanvas(projects[0])
  }
  await page.goto(`${base}/workspace?projectId=${projects[0].id}`)
  await page.getByRole('heading', { name: '页面不存在' }).waitFor()
  assert.equal(new URL(page.url()).pathname, '/design/404', '旧工作区入口不再重定向')
  assert.deepEqual(errors, [])
  assert.deepEqual(failedAssets, [])
  console.log('通过：侧栏、工作区路由与画布按需加载；两处创作档案使用 POST /asset/v1/page、当前 pathname 菜单头、大写分类与 offset 翻页，不传时区字段且不展示名称，音频添加可用，图片和视频不可拖拽；文本保存、刷新和项目切换正常，无页面异常或资源响应失败。')
} finally {
  releaseCanvas()
  await browser.close()
}
