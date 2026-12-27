// 为隔离浏览器冒烟脚本提供固定的 Token、当前用户和工作区菜单响应。
import { readFileSync } from 'node:fs'

export const smokeWorkspaceMenu = JSON.parse(readFileSync(new URL('./fixtures/workspaceMenu.json', import.meta.url), 'utf8'))
export const smokeUser = {
  username: 'smoke.user', id: 'smoke-user', uuid: '00000000-0000-4000-8000-000000000001',
  email: 'smoke@example.com', status: 1, identities: 1, tenant_id: 'smoke-tenant',
  is_multi_login: 1, fake_password: 0, join_time: '2026-01-01 10:00:00',
  last_login_time: '2026-01-02 10:00:00', roles: [],
  manager_tenant: {
    id: 'smoke-tenant', name: '冒烟测试租户', address: '', remark: '', status: 1,
    join_time: '2026-01-01 10:00:00', created_time: '2026-01-01 10:00:00', manager_id: 'smoke-user',
  },
}

// 在页面首次导航前注入测试身份与新菜单；调用方可传入自己的菜单树验证侧栏交互。
export async function installAuthSmokeFixture(page, menu = smokeWorkspaceMenu) {
  await page.addInitScript(() => {
    if (location.pathname.startsWith('/design/')) localStorage.setItem('access_token', 'smoke-token')
  })
  await page.route('**/api/v1/func/users/me', route => route.fulfill({
    json: { code: 200, msg: '请求成功', data: smokeUser },
  }))
  await page.route('**/sb-server/client/v1/products/design/workspace', route => route.fulfill({ json: menu }))
}
