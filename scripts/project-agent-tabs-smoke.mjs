// 通过隔离接口检查项目页三类 Tab 的分页条数、会话操作、服务端游标及 Reel/Image 新页签入口。
import assert from 'node:assert/strict'
import { chromium, expect } from '@playwright/test'
import { installAuthSmokeFixture } from './auth-smoke-fixture.mjs'

const base = process.env.WEB_BASE || 'http://127.0.0.1:8914/design'
const requests = []
const mutations = []
const titles = new Map([['Reel', '{"parts":[{"type":"text","text":"35345"}]}'], ['Image', '{"parts":[{"type":"text","text":"35345"}]}']])
const deleted = new Set()
const browser = await chromium.launch({ channel: 'msedge', headless: true })

try {
  const page = await browser.newPage()
  const pageErrors = []
  page.on('pageerror', error => pageErrors.push(error.message))
  await page.context().route('**/generate-media/chat-*', route =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>会话目标</title>' }))
  // 点击链接后检查弹出的目标页签，并确认原项目页仍留在当前页签。
  async function checkNewTab(activate, expectedPath) {
    const [popup] = await Promise.all([page.waitForEvent('popup'), activate()])
    await expect(popup).toHaveURL(`${new URL(base).origin}${expectedPath}`)
    await expect(page).toHaveURL(`${base}/projects`)
    await popup.close()
  }
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin !== new URL(base).origin) return route.abort()
    if (url.pathname === '/asset/v1/projects/page') {
      const { cursor, size } = route.request().postDataJSON()
      assert.equal(size, cursor ? 18 : 17)
      requests.push(cursor ? `canvas:${cursor}` : 'canvas')
      // 两批都返回足量且不重复的项目，验证新建卡片只在首批占一格。
      const items = Array.from({ length: size }, (_, index) => {
        const id = `${cursor || 'first'}-${index}`
        return { id, name: `项目-${id}`, version: 1, coverView: null,
          flowData: [{ flowId: `flow-${id}`, flowName: '画布', version: 0, sessionList: [] }],
          createdAt: '2026-10-21T08:14:33.740000Z', updatedAt: '2026-10-21T08:14:33.740000Z' }
      })
      return route.fulfill({ json: { code: 200, data: { items, nextCursor: cursor ? null : 'page-two' } } })
    }
    const mutation = url.pathname.match(/^\/agent-api\/v1\/agent\/conversations\/(Reel|Image)-first(\/title)?$/)
    if (mutation) {
      const agent = mutation[1]
      if (mutation[2]) {
        assert.equal(route.request().method(), 'PUT')
        const body = route.request().postDataJSON()
        assert.deepEqual(Object.keys(body), ['title'])
        titles.set(agent, body.title)
        mutations.push(`${agent}:rename:${body.title}`)
      } else {
        assert.equal(route.request().method(), 'DELETE')
        assert.equal(route.request().postData(), null)
        deleted.add(agent)
        mutations.push(`${agent}:delete`)
      }
      return route.fulfill({ json: { code: 200, msg: '请求成功' } })
    }
    if (url.pathname === '/agent-api/v1/agent/conversations') {
      const agent = url.searchParams.get('agent')
      const cursor = url.searchParams.get('cursor')
      const keyword = url.searchParams.get('keyword')
      requests.push(`${agent}:${keyword || 'all'}:${cursor || 'first'}`)
      assert.equal(url.searchParams.get('page_size'), cursor ? '18' : '17')
      assert.equal(url.searchParams.get('agent_family'), 'Muse')
      assert.ok(agent === 'Reel' || agent === 'Image')
      const item = { session_id: `${agent}-${cursor || 'first'}`, title: cursor ? (keyword ? '35345 第二页' : '第二页') : titles.get(agent),
        agent_family: 'muse', agent: agent.toLowerCase(), cover_url: null, execution_status: 'completed', read_status: 'read',
        latest_stream_id: null, icon: null, agent_label: agent, created_at: null, updated_at: '2026-10-21T08:14:33.740000' }
      const items = deleted.has(agent) || (keyword && !item.title.includes(keyword)) ? [] : [item]
      const hasMore = !cursor && items.length > 0
      return route.fulfill({ json: { code: 200, msg: '请求成功', data: { items, total: items.length,
        next_cursor: hasMore ? (keyword ? 'keyword-page-two' : 'page-two') : null, has_more: hasMore } } })
    }
    if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/asset/') || url.pathname.startsWith('/agent-api/')) return route.fulfill({ json: [] })
    return route.continue()
  })
  await installAuthSmokeFixture(page)
  await page.goto(`${base}/projects`)
  await expect(page.getByRole('tab', { name: '无限画布' })).toHaveAttribute('data-active')
  await expect(page.getByRole('textbox', { name: '搜索项目' })).toBeVisible()
  const tabs = await page.getByRole('tablist', { name: '项目类型' }).boundingBox()
  const search = await page.getByRole('textbox', { name: '搜索项目' }).boundingBox()
  const viewGroup = await page.getByRole('group', { name: '项目视图' }).boundingBox()
  const grid = await page.locator('.tc-pm__grid').boundingBox()
  assert.ok(tabs && search && viewGroup && grid)
  assert.ok(Math.abs(viewGroup.height - search.height) < 1, '视图按钮组与搜索框应等高')
  assert.ok(Math.abs(viewGroup.y - search.y) < 1, '视图按钮组与搜索框应上下对齐')
  assert.ok(Math.abs(tabs.x - grid.x) < 2, 'Tab 与项目网格应左对齐')
  assert.ok(Math.abs(search.x - grid.x) < 2, '搜索框与项目网格应左对齐')
  assert.ok(search.y >= tabs.y + tabs.height, '搜索框应位于 Tab 下方')
  assert.ok(grid.y >= search.y + search.height, '项目网格应位于搜索框下方')
  const canvasCreateBox = await page.getByRole('button', { name: /创建新的项目/ }).boundingBox()
  assert.ok(canvasCreateBox)
  // 比较控件和内部元素的实际样式，避免尺寸相同但图标被通用 Button 规则缩小。
  async function readCreateAppearance(locator) {
    return locator.evaluate(element => [element, ...element.querySelectorAll('span, svg')].map(node => {
      const style = getComputedStyle(node)
      return Object.fromEntries(['width', 'height', 'fontSize', 'fontWeight', 'lineHeight', 'color', 'backgroundColor', 'borderRadius', 'padding', 'gap', 'boxShadow']
        .map(key => [key, style[key]]))
    }))
  }
  const canvasCreate = page.getByRole('button', { name: /创建新的项目/ })
  const canvasAppearance = await readCreateAppearance(canvasCreate)
  await expect(canvasCreate.locator('svg')).toHaveCSS('width', '25px')
  await canvasCreate.hover()
  await page.waitForTimeout(200)
  const canvasHoverAppearance = await readCreateAppearance(canvasCreate)
  assert.deepEqual(requests, ['canvas'])
  // 用布局位置检查每行三张卡片，避免悬停动画影响测量。
  async function checkProjectRows(rowCount) {
    const cards = page.locator('.tc-pm__grid--cards > :is(.tc-pm__create-card, .tc-pm__card)')
    await expect(cards).toHaveCount(rowCount * 3)
    const rows = await cards.evaluateAll(nodes => Object.values(Object.groupBy(nodes, node => node.offsetTop)).map(row => row.length))
    assert.deepEqual(rows, Array(rowCount).fill(3))
  }
  await checkProjectRows(6)
  await page.getByRole('button', { name: '加载更多' }).click()
  await checkProjectRows(12)

  await page.getByRole('tab', { name: 'Reel' }).click()
  await expect(page.getByRole('region', { name: 'Reel 会话' })).toContainText('35345')
  const reelCreate = page.getByRole('link', { name: '创建新的Reel项目' })
  await expect(reelCreate).toHaveAttribute('href', '/generate-media/chat-reel')
  await expect(reelCreate).toHaveAttribute('target', '_blank')
  await expect(reelCreate).toHaveAttribute('rel', 'noopener noreferrer')
  assert.equal(await reelCreate.evaluate(element => element.parentElement?.firstElementChild === element), true, '新建卡片应位于列表首位')
  const reelCreateBox = await reelCreate.boundingBox()
  assert.ok(reelCreateBox)
  assert.ok(Math.abs(reelCreateBox.width - canvasCreateBox.width) < 2 && Math.abs(reelCreateBox.height - canvasCreateBox.height) < 2,
    'Reel 新建卡片尺寸应与无限画布一致')
  assert.deepEqual(await readCreateAppearance(reelCreate), canvasAppearance, '新建卡片及内部图标、文案的实际样式应相同')
  await reelCreate.hover()
  await page.waitForTimeout(200)
  assert.deepEqual(await readCreateAppearance(reelCreate), canvasHoverAppearance, '新建卡片悬停样式应相同')
  await checkNewTab(() => reelCreate.click(), '/generate-media/chat-reel')
  await expect(page.getByRole('textbox', { name: '搜索会话' })).toBeVisible()
  await page.getByRole('button', { name: '列表视图' }).click()
  await expect(page.getByRole('region', { name: 'Reel 会话' }).locator('article')).toHaveCount(1)
  await expect(page.getByRole('link', { name: '进入Reel会话 35345' })).toHaveAttribute('href', '/generate-media/chat-reel?session_id=Reel-first')
  await expect(page.getByRole('link', { name: '进入Reel会话 35345' })).toHaveAttribute('target', '_blank')
  await page.getByRole('button', { name: '加载更多' }).click()
  await expect(page.getByRole('region', { name: 'Reel 会话' }).locator('article')).toHaveCount(2)

  await page.getByRole('tab', { name: 'Image' }).click()
  await expect(page.getByRole('region', { name: 'Image 会话' })).toContainText('35345')
  await expect(page.getByRole('region', { name: 'Image 会话' }).locator('article')).toHaveCount(1)
  const imageCreate = page.getByRole('link', { name: '创建新的Image项目' })
  await expect(imageCreate).toHaveAttribute('href', '/generate-media/chat-image')
  await expect(imageCreate).toHaveAttribute('target', '_blank')
  await expect(imageCreate).toHaveClass(/min-h-16/)
  await checkNewTab(() => imageCreate.click(), '/generate-media/chat-image')
  await expect(page.getByRole('link', { name: '进入Image会话 35345' })).toHaveAttribute('href', '/generate-media/chat-image?session_id=Image-first')
  await expect(page.getByRole('link', { name: '进入Image会话 35345' })).toHaveAttribute('target', '_blank')
  assert.deepEqual(requests, ['canvas', 'canvas:page-two', 'Reel:all:first', 'Reel:all:page-two', 'Image:all:first'])

  for (const agent of ['Image', 'Reel']) {
    if (agent === 'Reel') await page.getByRole('tab', { name: 'Reel' }).click()
    const region = page.getByRole('region', { name: `${agent} 会话` })
    await page.getByRole('textbox', { name: '搜索会话' }).fill(' 35345 ')
    await expect.poll(() => requests.filter(value => value === `${agent}:35345:first`).length).toBe(1)
    await expect(region.locator('article')).toHaveCount(1)
    await region.getByRole('button', { name: '加载更多' }).click()
    await expect(region.locator('article')).toHaveCount(2)
    assert.ok(requests.includes(`${agent}:35345:keyword-page-two`), '搜索续页应保留 keyword')
    await region.getByRole('button', { name: '会话菜单：35345', exact: true }).click()
    await page.getByRole('menuitem', { name: '重命名' }).click()
    const dialog = page.getByRole('dialog', { name: '重命名会话' })
    await dialog.getByRole('textbox', { name: '会话名称' }).fill(`35345${agent}新标题`)
    await dialog.getByRole('button', { name: '保存' }).click()
    await expect(region).toContainText(`35345${agent}新标题`)
    await region.getByRole('button', { name: `会话菜单：35345${agent}新标题` }).click()
    await page.getByRole('menuitem', { name: '删除' }).click()
    const confirmation = page.getByRole('alertdialog')
    await confirmation.getByRole('button', { name: '取消' }).click()
    assert.equal(mutations.filter(value => value === `${agent}:delete`).length, 0)
    await region.getByRole('button', { name: `会话菜单：35345${agent}新标题` }).click()
    await page.getByRole('menuitem', { name: '删除' }).click()
    await confirmation.getByRole('button', { name: '删除' }).click()
    await expect(region).toContainText('暂无会话')
    await expect(region.getByRole('link', { name: `创建新的${agent}项目` })).toBeVisible()
    assert.ok(requests.includes(`${agent}:35345:first`), '搜索和重读应保持 keyword')
  }
  assert.deepEqual(mutations, ['Image:rename:35345Image新标题', 'Image:delete', 'Reel:rename:35345Reel新标题', 'Reel:delete'])
  assert.deepEqual(pageErrors, [])
  deleted.clear()
  await page.getByRole('tab', { name: '无限画布' }).click()
  await page.getByRole('tab', { name: 'Reel' }).click()
  const reelCard = page.getByRole('region', { name: 'Reel 会话' }).locator('article').filter({ has: page.getByRole('link', { name: '进入Reel会话 35345Reel新标题' }) })
  const reelCover = await reelCard.locator('div').first().boundingBox()
  assert.ok(reelCover)
  await checkNewTab(() => page.mouse.click(reelCover.x + reelCover.width / 2, reelCover.y + reelCover.height / 2),
    '/generate-media/chat-reel?session_id=Reel-first')
  await page.getByRole('tab', { name: 'Image' }).click()
  await checkNewTab(() => page.getByRole('link', { name: '进入Image会话 35345Image新标题' }).click(),
    '/generate-media/chat-image?session_id=Image-first')
  console.log('项目页 Reel/Image 新建卡片和会话卡片新页签、搜索、重命名、删除与游标检查通过')
} finally {
  await browser.close()
}
