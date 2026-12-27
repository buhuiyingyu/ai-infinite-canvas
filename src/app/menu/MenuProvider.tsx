// 按当前用户会话加载菜单，并在业务路由挂载前核对后端授予的页面入口。
import React from 'react'
import { useLocation } from 'react-router'
import { Button } from '@/components/AppButton'
import { getWorkspaceMenu, type WorkspaceMenuNode } from '@/api/workspaceMenu'
import ForbiddenPage from '@/page/errorpage/ForbiddenPage'
import CanvasLoading from '../CanvasLoading'
import { collectMuseRoutes, getLandingPath, getPermissionPath, keepAllowedTree, parseWorkspaceMenuData } from './menu'

type MenuContextValue = {
  items: WorkspaceMenuNode[]
  paths: ReadonlySet<string>
  landingPath: string | null
}

type MenuLoadState =
  | { userId: string; sessionVersion: number; status: 'ready'; items: WorkspaceMenuNode[] }
  | { userId: string; sessionVersion: number; status: 'error' }

const MenuContext = React.createContext<MenuContextValue | null>(null)

// 读取当前用户菜单；调用方必须位于菜单加载完成后的 Provider 内。
export function useMenu(): MenuContextValue {
  const menu = React.useContext(MenuContext)
  if (!menu) throw new Error('菜单尚未加载')
  return menu
}

// 菜单加载失败时展示明确状态，并允许重新读取。
function MenuStatusPage({ onRetry }: { onRetry: () => void }) {
  return <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
    <h1 className="text-xl font-semibold">菜单加载失败</h1>
    <Button onClick={onRetry}>重试</Button>
  </main>
}

// 在身份就绪后加载工作区菜单；业务路由缺少获准入口时显示 403，并隔离旧会话结果。
export default function MenuProvider({ userId, sessionVersion, children }: { userId: string; sessionVersion: number; children: React.ReactNode }) {
  const location = useLocation()
  const [menuLoad, setMenuLoad] = React.useState<MenuLoadState | null>(null)
  const [menuRetry, setMenuRetry] = React.useState(0)

  React.useEffect(() => {
    const controller = new AbortController()
    setMenuLoad(null)
    void getWorkspaceMenu(controller.signal).then(({ data }) => {
      if (!controller.signal.aborted) setMenuLoad({
        userId, sessionVersion, status: 'ready',
        items: keepAllowedTree(parseWorkspaceMenuData(data)),
      })
    }).catch(() => {
      if (!controller.signal.aborted) setMenuLoad({ userId, sessionVersion, status: 'error' })
    })
    return () => controller.abort()
  }, [userId, sessionVersion, menuRetry])

  // effect 执行前也要核对会话，避免一次渲染短暂复用旧菜单。
  const current = menuLoad && menuLoad.userId === userId && menuLoad.sessionVersion === sessionVersion ? menuLoad : null
  const menu = React.useMemo(() => {
    const items = current?.status === 'ready' ? current.items : []
    return { items, paths: collectMuseRoutes(items), landingPath: getLandingPath(items) }
  }, [current])

  if (!current) return <CanvasLoading title="正在加载菜单…" />
  if (current.status === 'error') return <MenuStatusPage onRetry={() => setMenuRetry(value => value + 1)} />
  // 先判定已实现页面的授权，空菜单也应显示 403；未知地址仍交给现有 404 路由。
  const permissionPath = getPermissionPath(location.pathname)
  if (permissionPath && !menu.paths.has(permissionPath)) {
    return <ForbiddenPage landingPath={menu.landingPath} />
  }
  return <MenuContext.Provider value={menu}>{children}</MenuContext.Provider>
}
