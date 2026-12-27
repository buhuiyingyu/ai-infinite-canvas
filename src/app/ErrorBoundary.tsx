// 将资源加载错误交给独立恢复弹窗，其他渲染错误继续展示通用错误页。
import { Button as UiButton } from '@/components/AppButton'
import React from 'react'
import { useRouteError } from 'react-router'
import { isResourceLoadError, resourceLoadRecovery } from './resourceLoadRecovery'

type State = { error: Error | null }

// 保留通用渲染错误的中文提示和原址刷新入口。
function RenderErrorPage() {
  return <main role="alert" className="max-w-160 p-6" style={{ margin: '20vh auto' }}>
    <h1>页面加载失败</h1><p>应用遇到了意外错误，请刷新页面后重试。</p>
    <UiButton variant="ghost" type="button" onClick={() => window.location.reload()}>刷新页面</UiButton>
  </main>
}

// React Router 会先于外层错误边界捕获懒加载拒绝，因此在路由内也接入同一个恢复器。
export function RouteErrorBoundary() {
  const error = useRouteError()
  React.useEffect(() => { resourceLoadRecovery.handleError(error) }, [error])
  return isResourceLoadError(error) ? null : <RenderErrorPage />
}

// 捕获路由之外的渲染错误，资源失败时保留外层弹窗宿主。
export class ErrorBoundary extends React.Component<React.PropsWithChildren, State> {
  state: State = { error: null }

  // 记录异常以停止重复渲染失败的子树。
  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  // 保留诊断日志，并让资源错误使用统一刷新次数限制。
  componentDidCatch(error: Error, info: React.ErrorInfo) {
    resourceLoadRecovery.handleError(error)
    console.error('Unhandled render error', error, info)
  }

  // 分包错误由独立弹窗展示，普通异常保留原有错误页面。
  render() {
    if (!this.state.error) return this.props.children

    return isResourceLoadError(this.state.error) ? null : <RenderErrorPage />
  }
}
