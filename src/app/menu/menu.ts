// 按接口原始路径派生 Muse 菜单权限，并转换 BrowserRouter 使用的应用内路径。
import type { WorkspaceMenuNode, WorkspaceMenuResponse } from '@/api/workspaceMenu'
import { GITHUB_OAUTH_CALLBACK_PATH, STUDIO_PATH, USAGE_PATH } from '../routes'

const menuBasePath = import.meta.env.BASE_URL.replace(/\/+$/, '')

// 菜单仅核对产品归属和导航安全，不逐项校验名称、图标、权限或子项字段。
export function parseWorkspaceMenuData(data: unknown): WorkspaceMenuNode[] {
  const response = data as WorkspaceMenuResponse['data']
  if (response.product_code !== 'design') throw new Error('菜单产品归属不一致')
  const pending = [...response.menu_tree]
  while (pending.length) {
    const node = pending.pop()!
    if (node.type === 'page' && !/^\/(?!\/)[^?#\\\x00-\x1f]*$/.test(node.path)) throw new Error('菜单链接不安全')
    pending.push(...node.children)
  }
  return response.menu_tree
}

// 只剥离当前产品的完整基址，避免把其他产品路径误当作 Muse 站内链接。
export function getLocalMenuPath(path: string): string | null {
  if (path === menuBasePath || (!menuBasePath && path === '/')) return '/'
  return path.startsWith(`${menuBasePath}/`) ? path.slice(menuBasePath.length) : null
}

// 将应用内地址还原为接口菜单使用的站点根路径。
export function getMenuPath(path: string): string {
  return `${menuBasePath}${path === '/' ? '' : path}` || '/'
}

// 只有明确授权的页面可进入权限树；保留隐藏页面用于直接地址授权。
export function keepAllowedTree(nodes: WorkspaceMenuNode[]): WorkspaceMenuNode[] {
  return nodes.flatMap((node): WorkspaceMenuNode[] => {
    if (node.type === 'page' && node.allowed !== true) return []
    const children = keepAllowedTree(node.children)
    if (node.type === 'directory' && children.length === 0) return []
    return [{ ...node, children }]
  })
}

// 收集已获准的 Muse 接口路径；其他产品页面仍可显示，但不挂载到当前 Router。
export function collectMuseRoutes(nodes: WorkspaceMenuNode[]): Set<string> {
  const routes = new Set<string>()
  const pending = [...nodes]
  while (pending.length > 0) {
    const node = pending.pop()!
    if (node.type === 'page' && getLocalMenuPath(node.path) !== null) routes.add(node.path)
    pending.push(...node.children)
  }
  return routes
}

// 只为已实现的业务路由查找菜单权限；用量统计独立授权，未知地址交给 404。
export function getPermissionPath(pathname: string): string | null {
  const path = pathname.replace(/\/+$/, '') || '/'
  if (path === '/' || path === '/spaces' || path === '/skills' || path === USAGE_PATH) return getMenuPath(path)
  if (path === '/projects' || path.startsWith('/projects/')) return getMenuPath('/projects')
  if (path === STUDIO_PATH || path.startsWith(`${STUDIO_PATH}/`) || path === GITHUB_OAUTH_CALLBACK_PATH) return getMenuPath(STUDIO_PATH)
  return null
}

// 首页优先；否则按接口顺序选择可见 Muse 页面，最后才使用隐藏入口。
export function getLandingPath(nodes: WorkspaceMenuNode[]): string | null {
  const pages: { path: string; visible: boolean }[] = []
  const pending = nodes.slice().reverse().map(node => ({ node, hidden: false }))
  while (pending.length > 0) {
    const { node, hidden } = pending.pop()!
    const nextHidden = hidden || (node.type === 'page' && node.hidden_entry)
    if (node.type === 'page') {
      const path = getLocalMenuPath(node.path)
      if (path !== null) pages.push({ path, visible: !nextHidden })
    }
    pending.push(...node.children.slice().reverse().map(child => ({ node: child, hidden: nextHidden })))
  }
  return pages.find(page => page.path === '/')?.path
    ?? pages.find(page => page.visible)?.path
    ?? pages[0]?.path
    ?? null
}
