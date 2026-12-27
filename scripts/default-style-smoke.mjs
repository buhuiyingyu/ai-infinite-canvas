// 在隔离生产预览检查工作区默认样式，为当前资产分页协议提供空页夹具。
import assert from 'node:assert/strict'
import { chromium } from '@playwright/test'
import { installAuthSmokeFixture } from './auth-smoke-fixture.mjs'

// 在生产预览上检查默认样式，接口由本脚本隔离模拟。
const base = process.env.WEB_BASE || 'http://127.0.0.1:8893/design'
const browser = await chromium.launch({ headless: true, channel: 'msedge' })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.route('**/*', async route => {
    const url = new URL(route.request().url())
    if (url.origin !== new URL(base).origin) return route.abort()
    const project = { id: 'default-style-check', name: '默认样式验证项目', createdAt: '2026-10-13T00:00:00Z', updatedAt: '2026-10-13T00:00:00Z' }
    if (url.pathname === '/asset/v1/projects/page') return route.fulfill({ json: { code: 200, message: '请求成功', data: { items: [project], nextCursor: null } } })
    if (url.pathname === '/asset/v1/page') return route.fulfill({ json: { code: 200, message: '请求成功', data: { items: [], nextOffset: null } } })
    if (!url.pathname.startsWith('/api/')) return route.continue()
    // 资产列表使用分页对象；空数组会让页面把 items 设为 undefined 并触发错误边界。
    return route.fulfill({ json: [] })
  })
  await installAuthSmokeFixture(page)
  for (const [path, selector] of [['/', '.workspace-home'], ['/projects', '.tc-pm__card'], ['/spaces', '.archive-gallery'], ['/studio?projectId=default-style-check', '.react-flow']]) {
    await page.emulateMedia({ colorScheme: 'light' })
    await page.goto(`${base}${path}`)
    if (path === '/spaces') await page.getByRole('tab', { name: '创作档案' }).click()
    await page.locator(selector).first().waitFor()
    const styles = () => page.evaluate(selector => {
      const root = getComputedStyle(document.documentElement)
      const target = getComputedStyle(document.querySelector(selector))
      const color = document.createElement('span').style
      color.color = root.getPropertyValue('--card').trim()
      return { scheme: root.colorScheme, surface: color.color, background: target.backgroundColor, color: target.color }
    }, selector)
    const defaultStyles = await styles()
    assert.equal(defaultStyles.scheme, 'light')
    assert.equal(defaultStyles.surface, 'rgb(255, 255, 255)')
    await page.emulateMedia({ colorScheme: 'dark' })
    assert.deepEqual(await styles(), defaultStyles)
  }
  assert.deepEqual(errors, [])
  console.log('通过：首页、项目、创作档案及画布保持浅色；深色系统偏好不改变默认颜色；无页面异常。')
} finally {
  await browser.close()
}
