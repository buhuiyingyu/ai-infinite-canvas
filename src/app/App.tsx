import React from 'react'
import { Link, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router'
import CanvasLoading from './CanvasLoading'
import { getAuthToken, useAuth } from '@/stores/authStore'
import { useAuthStatus } from '@/storeHooks/useAuthStatus'
import { buildLoginUrl } from '@/lib/auth/loginRedirect'
import { getCurrentUser } from '@/api/auth'
import ProjectManagerPage from '@/page/projectpage/ProjectManagerPage'
import ProjectDefaultEntryRedirectPage from '@/page/projectpage/ProjectDefaultEntryRedirectPage'
import WorkspaceHomePage from '@/page/mainpage/WorkspaceHomePage'
import MySpacePage from '@/page/spacepage/MySpacePage'
import SkillLibraryPage from '@/page/skillpage/SkillLibraryPage'
import UsagePage from '@/page/usagepage/UsagePage'
import CurrentUserErrorPage from '../page/errorpage/CurrentUserErrorPage'
import NotFoundPage from '../page/errorpage/NotFoundPage'
import { AUTH_ERROR_PATH, GITHUB_OAUTH_CALLBACK_PATH, STUDIO_PATH, USAGE_PATH } from './routes'
import MenuProvider from './menu/MenuProvider'
import WorkspaceLayout from './WorkspaceLayout'
import { useHomeChatEntryLifecycle } from './useHomeChatEntryLifecycle'
import { ResourceLoadReady } from './ResourceLoadStatus'

const CanvasApp = React.lazy(() => import('../page/canvaspage/CanvasApp'))

// 在身份就绪后渲染工作区首页，并按用户 ID 隔离页面状态。
function RootEntryPage() {
  const user = useAuth((state) => state.user)
  return <WorkspaceHomePage key={user!.id} />
}

// 根据路由参数进入项目的默认画布。
function ProjectEntryPage() {
  const { projectId = '' } = useParams()
  return <ProjectDefaultEntryRedirectPage projectId={projectId} />
}

// 校验 Studio 身份并懒加载画布；模块挂载后按已进入编辑页面处理资源错误。
function CanvasRoute() {
  const location = useLocation()
  if (location.pathname === STUDIO_PATH || location.pathname.startsWith(`${STUDIO_PATH}/`)) {
    const params = new URLSearchParams(location.search)
    const projectId = params.get('projectId')
    const flowId = params.get('flowId')
    const sessionId = params.get('sessionId')
    if (!projectId?.trim() || projectId !== projectId.trim() || !flowId?.trim() || flowId !== flowId.trim() ||
      (sessionId !== null && (!sessionId.trim() || sessionId !== sessionId.trim()))) {
      return <main role="alert" className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
        <p>画布地址缺少有效的项目或画布标识。</p><Link className="text-primary underline" to="/projects">返回项目列表</Link>
      </main>
    }
  }
  return <React.Suspense fallback={<CanvasLoading />}><CanvasApp /><ResourceLoadReady /></React.Suspense>
}

// 声明业务路由并记录工作区就绪；画布需等懒加载模块挂载，菜单授权由外层判定。
function WorkspaceRoutes() {
  const { pathname } = useLocation()
  const isCanvasRoute = pathname === STUDIO_PATH || pathname.startsWith(`${STUDIO_PATH}/`) || pathname === GITHUB_OAUTH_CALLBACK_PATH
  return <><ResourceLoadReady enabled={!isCanvasRoute} /><Routes>
    <Route path={AUTH_ERROR_PATH} element={<CurrentUserErrorPage />} />
    <Route path="/404" element={<NotFoundPage />} />
    <Route path="/projects/:projectId" element={<ProjectEntryPage />} />
    <Route element={<WorkspaceLayout />}>
      <Route path="/" element={<RootEntryPage />} />
      <Route path="/projects/*" element={<ProjectManagerPage />} />
      <Route path="/spaces" element={<MySpacePage />} />
      <Route path="/skills" element={<SkillLibraryPage />} />
      <Route path={USAGE_PATH} element={<UsagePage />} />
    </Route>
    <Route path={`${STUDIO_PATH}/*`} element={<CanvasRoute />} />
    <Route path={GITHUB_OAUTH_CALLBACK_PATH} element={<CanvasRoute />} />
    <Route path="*" element={<Navigate to="/404" replace />} />
  </Routes></>
}

// 从错误页的 from 参数恢复站内地址；拒绝外部地址与错误页自身，避免跳转循环。
function getReturnPath(pathname: string, search: string, hash: string): string {
  const candidate = pathname === AUTH_ERROR_PATH
    ? new URLSearchParams(search).get('from') || '/'
    : `${pathname}${search}${hash}`
  if (!candidate.startsWith('/') || candidate.startsWith('//') || candidate.startsWith('/\\')) return '/'
  if (candidate.split(/[?#]/, 1)[0] === AUTH_ERROR_PATH) return '/'
  return candidate
}

// 启动时校验 Token、查询 me，再由菜单模块加载当前用户入口并挂载业务路由。
// 无 Token 时携带当前地址跳登录；同时按目标路由管理首页单次交接的离开清理。
export default function App() {
  useHomeChatEntryLifecycle()
  const requestedCurrentUser = React.useRef(false)
  const location = useLocation()
  const navigate = useNavigate()
  const { token, user, userLoading, sessionVersion } = useAuthStatus()
  const returnPath = getReturnPath(location.pathname, location.search, location.hash)
  React.useEffect(() => {
    if (requestedCurrentUser.current) return
    // StrictMode 会重复执行开发环境的 effect，先标记可避免重复请求。
    requestedCurrentUser.current = true
    if (!getAuthToken()) {
      window.location.replace(buildLoginUrl())
      return
    }
    const sessionVersion = useAuth.getState().sessionVersion
    void getCurrentUser().then(({ data }) => {
      if (typeof data?.id !== 'string' || !data.id.trim()) {
        throw new Error('当前用户响应无效')
      }
      const auth = useAuth.getState()
      if (auth.sessionVersion === sessionVersion && auth.token) {
        auth.setUser(data)
        if (location.pathname === AUTH_ERROR_PATH) navigate(returnPath, { replace: true })
      }
    }).catch(() => {
      // 刷新失败的 401 已清理会话并跳登录；其他 me 错误才进入错误页。
      const auth = useAuth.getState()
      if (auth.sessionVersion === sessionVersion && auth.token) {
        navigate(`${AUTH_ERROR_PATH}?from=${encodeURIComponent(returnPath)}`, { replace: true })
      }
    }).finally(() => {
      const auth = useAuth.getState()
      if (auth.sessionVersion === sessionVersion) auth.finishUserLoading()
    })
  }, [navigate, location.pathname, returnPath])

  // 无 Token 或等待用户资料时不挂载业务页，避免鉴权跳转前出现页面闪烁。
  if (!token || userLoading) return <CanvasLoading title="正在获取用户信息…" />
  if (!user && location.pathname !== AUTH_ERROR_PATH) {
    return <Navigate to={`${AUTH_ERROR_PATH}?from=${encodeURIComponent(returnPath)}`} replace />
  }
  if (!user) return <CurrentUserErrorPage />
  return <MenuProvider userId={user.id} sessionVersion={sessionVersion}><WorkspaceRoutes /></MenuProvider>
}
