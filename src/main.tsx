// 挂载应用、数据路由和独立资源恢复弹窗，保留聊天离开前的异步确认。
import './styles/tailwind.css'
import React from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router'
import App from './app/App'
import { ErrorBoundary, RouteErrorBoundary } from './app/ErrorBoundary'
import { installResourceLoadRecovery } from './app/resourceLoadRecovery'
import { ResourceLoadRecoveryDialog } from './app/ResourceLoadStatus'
import { Notifications } from '@/components/ui/notifications'
import { ModalsProvider } from '@/components/ui/modals'
import './styles/base.less'
import './styles/styles.less'
import './page/canvaspage/chat/aiChatPanel.less'

const container = document.getElementById('root')
if (!container) throw new Error('未找到页面根容器')
const root = createRoot(container)
const disposeResourceLoadRecovery = installResourceLoadRecovery()
if (import.meta.hot) import.meta.hot.dispose(disposeResourceLoadRecovery)
const router = createBrowserRouter([{ path: '*', element: <App />, errorElement: <RouteErrorBoundary /> }], { basename: import.meta.env.BASE_URL })

root.render(
  <React.StrictMode>
    <ModalsProvider>
      {/* 全局提示顶部居中，层级为 80，高于弹窗、菜单和悬浮提示。 */}
      <Notifications position="top-center" zIndex={80} />
      <ErrorBoundary>
        <RouterProvider router={router} />
      </ErrorBoundary>
      <ResourceLoadRecoveryDialog />
    </ModalsProvider>
  </React.StrictMode>
)
