// 在生产预览中验证启动鉴权、错误路由和 Token 刷新的浏览器行为。
import assert from 'node:assert/strict'
import { chromium } from '@playwright/test'
import { smokeUser, smokeWorkspaceMenu } from './auth-smoke-fixture.mjs'

const base = (process.env.WEB_BASE || 'http://127.0.0.1:8893/design').replace(/\/$/, '')
const browser = await chromium.launch({ headless: true, channel: 'msedge' })

try {
  // 无 Token 必须携带完整原地址进入登录页，不发出 me 请求。
  {
    const context = await browser.newContext()
    let meRequests = 0
    await context.route('**/api/v1/func/users/me', route => {
      meRequests++
      return route.fulfill({ json: { code: 200, data: smokeUser } })
    })
    const page = await context.newPage()
    const originalUrl = `${base}/projects?projectId=smoke#preview`
    await page.goto(originalUrl)
    await page.waitForURL(url => url.pathname === '/user/login')
    assert.equal(new URL(page.url()).searchParams.get('redirect'), originalUrl)
    assert.equal(meRequests, 0)
    await context.close()
  }

  // me 的其他错误进入独立路由；刷新后成功则回到原站内地址。
  {
    const context = await browser.newContext()
    await context.addInitScript(() => {
      if (location.pathname.startsWith('/design/')) localStorage.setItem('access_token', 'smoke-token')
    })
    let meShouldFail = true
    await context.route('**/api/v1/func/users/me', route => route.fulfill({
      json: meShouldFail ? { code: 500, msg: '查询失败' } : { code: 200, msg: '请求成功', data: smokeUser },
    }))
    await context.route('**/asset/v1/projects/page', route => route.fulfill({ json: { code: 200, message: '请求成功', data: { items: [], nextCursor: null } } }))
    await context.route('**/sb-server/client/v1/products/design/workspace', route => route.fulfill({ json: smokeWorkspaceMenu }))
    const page = await context.newPage()
    await page.goto(`${base}/projects?projectId=smoke`)
    await page.waitForURL('**/design/error?from=*')
    assert.equal(new URL(page.url()).searchParams.get('from'), '/projects?projectId=smoke')
    await page.getByRole('alert').getByText('用户信息加载失败').waitFor()
    meShouldFail = false
    await page.reload()
    await page.waitForURL('**/design/projects?projectId=smoke')
    await context.close()
  }

  // me 的 401 使用原 Bearer 刷新，保存新 Token 后重试原请求一次。
  {
    const context = await browser.newContext()
    await context.addInitScript(() => {
      if (location.pathname.startsWith('/design/')) localStorage.setItem('access_token', 'old-token')
    })
    let meRequests = 0
    let refreshRequests = 0
    await context.route('**/api/v1/func/users/me', route => {
      meRequests++
      const authorization = route.request().headers().authorization
      if (authorization === 'Bearer new-token') {
        return route.fulfill({ json: { code: 200, msg: '请求成功', data: smokeUser } })
      }
      assert.equal(authorization, 'Bearer old-token')
      return route.fulfill({ status: 401, json: { code: 401 } })
    })
    await context.route('**/api/v1/auth/token/refresh', route => {
      refreshRequests++
      assert.equal(route.request().method(), 'POST')
      assert.equal(route.request().headers().authorization, 'Bearer old-token')
      assert.equal(route.request().postData(), null)
      return route.fulfill({ json: { code: 200, data: { access_token: 'new-token' } } })
    })
    await context.route('**/asset/v1/projects/page', route => route.fulfill({ json: { code: 200, message: '请求成功', data: { items: [], nextCursor: null } } }))
    await context.route('**/sb-server/client/v1/products/design/workspace', route => route.fulfill({ json: smokeWorkspaceMenu }))
    const page = await context.newPage()
    await page.goto(`${base}/`)
    await page.getByRole('navigation', { name: '主导航' }).waitFor()
    assert.equal(await page.evaluate(() => localStorage.getItem('access_token')), 'new-token')
    assert.equal(meRequests, 2)
    assert.equal(refreshRequests, 1)
    await context.close()
  }

  // 刷新失败必须清除 Token，并携带完整原地址进入登录页。
  {
    const context = await browser.newContext()
    await context.addInitScript(() => {
      if (location.pathname.startsWith('/design/')) localStorage.setItem('access_token', 'expired-token')
    })
    await context.route('**/api/v1/func/users/me', route => route.fulfill({ status: 401, json: { code: 401 } }))
    await context.route('**/api/v1/auth/token/refresh', route => route.fulfill({ status: 401, json: { code: 401 } }))
    const page = await context.newPage()
    const originalUrl = `${base}/studio?projectId=smoke#preview`
    await page.goto(originalUrl)
    await page.waitForURL(url => url.pathname === '/user/login')
    assert.equal(new URL(page.url()).searchParams.get('redirect'), originalUrl)
    assert.equal(await page.evaluate(() => localStorage.getItem('access_token')), null)
    await context.close()
  }

  console.log('通过：两处登录跳转携带完整 redirect、me 错误页及刷新返回、401 刷新重试与失效清理。')
} finally {
  await browser.close()
}
