// 用隔离接口验证项目视图、单项操作的 version 正文和零版本传递，不操作真实项目。
import assert from 'node:assert/strict'
import { chromium, expect } from '@playwright/test'
import { installAuthSmokeFixture } from './auth-smoke-fixture.mjs'

const base = process.env.WEB_BASE || 'http://127.0.0.1:8913/design'
const projects = ['待改名项目', '画布项目'].map((name, index) => ({
  id: `mutation-${index}`, name, version: index === 0 ? 0 : index + 10,
  flowData: [{ flowId: `flow-mutation-${index}`, flowName: '画布', version: 0, sessionList: [{ sessionId: `session-mutation-${index}`, name: '会话' }] }],
  coverAssetId: null, coverUrl: null, coverView: null,
  createdAt: '2026-11-12T00:00:00Z', updatedAt: '2026-11-12T00:00:00Z',
}))
const removed = new Set()
const renames = []
const deletes = []
const unexpected = []
let failRename = true
const browser = await chromium.launch({ channel: 'msedge', headless: true })

try {
  const page = await browser.newPage()
  const pageErrors = []
  page.on('pageerror', error => pageErrors.push(error.message))
  await page.route('**/*', route => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.origin !== new URL(base).origin) return route.abort()
    const path = url.pathname
    if (path === '/asset/v1/projects/page') {
      const input = request.postDataJSON()
      const items = projects.filter(project => !removed.has(project.id) && (!input.name || project.name.includes(input.name)))
      return route.fulfill({ json: { code: 200, message: '请求成功', data: { items: items.slice(0, input.size), nextCursor: null } } })
    }
    if (/^\/asset\/v1\/projects\/[^/]+$/.test(path) && ['PUT', 'DELETE'].includes(request.method())) {
      const project = projects.find(item => item.id === path.split('/').pop())
      const input = request.postDataJSON()
      const rename = request.method() === 'PUT'
      assert.deepEqual(Object.keys(input).sort(), rename ? ['name', 'operationId', 'version'] : ['operationId', 'version'])
      assert.match(input.operationId, /^[\da-f]{8}-[\da-f]{4}-7[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i)
      assert.equal(input.version, project.version)
      ;(rename ? renames : deletes).push({ id: project.id, ...input })
      if (rename && failRename) { failRename = false; return route.fulfill({ status: 503, json: { message: '改名暂不可用' } }) }
      if (rename) { project.name = input.name; project.version += 7 }
      else removed.add(project.id)
      return route.fulfill({ json: { code: 200, message: '请求成功', data: null } })
    }
    // 快照分别提供项目最新版本和画布零版本，改名后回读随项目版本推进。
    const project = projects.find(item => path === `/asset/v1/flows/flow-${item.id}`)
    if (project && request.method() === 'GET') {
      const flowId = `flow-${project.id}`
      return route.fulfill({ json: { code: 200, data: {
        flowId, projectData: { id: project.id, name: project.name, version: project.version }, name: '画布', version: 0,
        flowList: [{ flowId, name: '画布', version: 0 }], sessionList: [{ sessionId: `session-${project.id}`, name: '会话', version: 0 }],
        viewport: { x: 0, y: 0, zoom: 1 }, nodeList: [], createdAt: project.createdAt, updatedAt: project.updatedAt,
      } } })
    }
    if (path === '/agent-api/v1/agent/canvas/memory/context') return route.fulfill({ json: { code: 200, data: { items: [], nextCursor: null, hasMore: false, total: null, activeRun: null } } })
    if (path.startsWith('/imagestudio/')) return route.fulfill({ status: 503, json: { message: '隔离测试未提供画布配置' } })
    if (path.startsWith('/api/') || path.startsWith('/agent-api/') || path.startsWith('/asset/')) {
      if (['PUT', 'DELETE', 'POST'].includes(request.method())) unexpected.push(`${request.method()} ${path}`)
      return route.fulfill({ json: [] })
    }
    return route.continue()
  })
  await installAuthSmokeFixture(page)
  await page.goto(`${base}/projects`)
  await page.locator('.tc-pm__card').first().waitFor()
  const projectGrid = page.locator('.tc-pm__grid')
  const gridButton = page.getByRole('button', { name: '卡片视图' })
  const listButton = page.getByRole('button', { name: '列表视图' })
  await expect(gridButton).toHaveAttribute('aria-pressed', 'true')
  await listButton.click()
  await expect(listButton).toHaveAttribute('aria-pressed', 'true')
  await expect(projectGrid).toHaveClass(/grid-cols-1/)
  await expect(projectGrid).toHaveCSS('row-gap', '4px')
  await expect(page.locator('.tc-pm__card').first()).toHaveClass(/flex-row/)
  await expect(page.locator('.tc-pm__card').first()).not.toHaveClass(/ring-[12]/)
  await expect(page.locator('.tc-pm__card').first()).toHaveCSS('border-width', '0px')
  await expect(page.locator('.tc-pm__card').first()).toHaveCSS('flex-direction', 'row')
  await expect(page.locator('.tc-pm__card').first().locator('.tc-pm__cover')).toHaveCSS('width', '44px')
  await expect(page.getByRole('button', { name: '创建新的项目' })).toHaveClass(/flex-row/)
  await page.locator('.tc-pm__card').first().getByRole('button', { name: '项目菜单' }).click()
  await expect(page.getByRole('menuitem', { name: '重命名' })).toBeVisible()
  await page.keyboard.press('Escape')
  await gridButton.click()
  await expect(gridButton).toHaveAttribute('aria-pressed', 'true')
  await expect(projectGrid).toHaveClass(/grid-cols-2/)
  await expect(page.locator('.tc-pm__card').first()).toHaveCSS('flex-direction', 'column')
  await expect(page.getByRole('checkbox')).toHaveCount(0)
  await expect(page.getByRole('button', { name: '批量删除' })).toHaveCount(0)
  await expect(page.getByRole('textbox', { name: '搜索项目' })).toBeVisible()
  await page.locator('.tc-pm__card').filter({ hasText: '待改名项目' }).getByRole('button', { name: '项目菜单' }).click()
  await page.getByRole('menuitem', { name: '重命名' }).click()
  const renameDialog = page.getByRole('dialog', { name: '重命名', exact: true })
  await renameDialog.getByRole('textbox').fill('项目新名')
  await renameDialog.getByRole('button', { name: '保存' }).click()
  await expect(page.getByText('改名暂不可用', { exact: true })).toBeVisible()
  await renameDialog.getByRole('button', { name: '保存' }).click()
  await expect(renameDialog).toBeHidden()
  assert.equal(renames[0].version, 0)
  assert.notEqual(renames[0].operationId, renames[1].operationId, '再次触发直接提交新请求')

  await page.locator('.tc-pm__card').filter({ hasText: '项目新名' }).getByRole('button', { name: '项目菜单' }).click()
  await page.getByRole('menuitem', { name: '删除', exact: true }).click()
  const deleteDialog = page.getByRole('alertdialog')
  await expect(deleteDialog).toContainText('确定删除「项目新名」吗？')
  await deleteDialog.getByRole('button', { name: '取消', exact: true }).click()
  await expect(deleteDialog).toBeHidden()
  assert.equal(deletes.length, 0, '取消单项删除不发送请求')
  await page.locator('.tc-pm__card').filter({ hasText: '项目新名' }).getByRole('button', { name: '项目菜单' }).click()
  await page.getByRole('menuitem', { name: '删除', exact: true }).click()
  await deleteDialog.getByRole('button', { name: '删除', exact: true }).click()
  await expect(deleteDialog).toBeHidden()
  assert.equal(deletes[0].version, 7, '改名后删除使用列表返回的新版本')
  await expect(page.locator('.tc-pm__card').filter({ hasText: '项目新名' })).toHaveCount(0)
  await expect(page.getByRole('textbox', { name: '搜索项目' })).toBeVisible()

  await page.goto(`${base}/`)
  await page.locator('.workspace-home__project').click()
  const nav = page.getByRole('toolbar', { name: '画布导航' })
  await nav.getByRole('button', { name: '重命名项目：画布项目' }).click()
  const titleInput = nav.getByRole('textbox', { name: '项目名称' })
  await titleInput.fill('画布新名')
  await titleInput.press('Enter')
  await expect(nav.getByRole('button', { name: '重命名项目：画布新名' })).toBeVisible()
  assert.equal(renames.at(-1).version, 11, '卡片版本随项目进入画布')
  assert.deepEqual(unexpected, [], '不得调用旧写接口或级联删除接口')
  assert.deepEqual(pageErrors, [])
  console.log('项目管理无多选入口、单项改名与软删除及画布版本隔离检查通过')
} finally {
  await browser.close()
}
