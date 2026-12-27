// 路由离开目标画布时清理首页交接；组件模拟卸载和页面刷新不重建标识。
import React from 'react'
import { useLocation } from 'react-router'
import { useHomeChatEntryStore } from '@/stores/homeChatEntryStore'
import { STUDIO_PATH } from './routes'

// 只在路由改变时读取交接，允许首页在导航前先写入一次性标识。
export function useHomeChatEntryLifecycle() {
  const location = useLocation()
  React.useEffect(() => {
    const entry = useHomeChatEntryStore.getState().entry
    if (!entry) return
    const params = new URLSearchParams(location.search)
    if (location.pathname !== STUDIO_PATH || params.get('projectId') !== entry.projectId || params.get('flowId') !== entry.flowId
      || (params.has('sessionId') && params.get('sessionId') !== entry.sessionId)) {
      useHomeChatEntryStore.getState().clearEntry(entry.requestId)
    }
  }, [location.pathname, location.search])
}
