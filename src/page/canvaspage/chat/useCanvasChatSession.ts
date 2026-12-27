// 文件职责：在画布快照确认归属后准备会话；URL 补齐前不激活聊天运行态。
import React from 'react'
import { ensureProjectChatSession, type CanvasChatSession } from '@/api/projectChat'
import type { FlowDto } from '@/lib/flows/flowTypes'
import { useAuth } from '@/stores/authStore'
import { useAiChatRuntimeStore } from '@/stores/chatRuntimeStore'
import { chatStorageKey } from './chatStorage'

// 读取快照中的会话目录；只有明确的空数组才允许申请并绑定新会话。
export function useCanvasChatSession(projectId: string, flowId: string, urlSessionId = '', snapshot: FlowDto | null = null) {
  const user = useAuth(state => state.user)
  const userLoading = useAuth(state => state.userLoading)
  const sessionVersion = useAuth(state => state.sessionVersion)
  const scope = chatStorageKey('project', projectId, flowId, `${user?.id}:${user?.tenant_id}:${sessionVersion}`)
  const ready = Boolean(user && !userLoading && projectId && flowId && snapshot?.id === flowId && snapshot.ownerId === projectId)
  const [prepared, setPrepared] = React.useState<{ scope: string; snapshot: FlowDto; binding: CanvasChatSession } | null>(null)
  const [error, setError] = React.useState('')
  const [loading, setLoading] = React.useState(false)
  const [version, reloadSessions] = React.useReducer(value => value + 1, 0)

  React.useEffect(() => () => useAiChatRuntimeStore.getState().clearCurrentSession(), [scope, urlSessionId])

  React.useEffect(() => {
    let disposed = false
    setError('')
    if (!ready || urlSessionId) { setLoading(false); return }
    setLoading(true)
    // 快照目录在当前画布确认后使用；缺字段不能误判为新会话。
    void (async () => {
      if (!Array.isArray(snapshot?.sessionList)) throw new Error('画布响应缺少会话绑定列表')
      const project = { id: projectId, canvases: [{ id: flowId, sessions: snapshot.sessionList.map(item => ({ id: item.sessionId })) }] }
      return ensureProjectChatSession(project, flowId)
    })().then(binding => {
      if (binding.projectId !== projectId || binding.flowId !== flowId) throw new Error('会话绑定与当前画布不匹配')
      if (!disposed) setPrepared({ scope, snapshot: snapshot!, binding })
    }).catch(cause => {
      if (!disposed) setError(cause instanceof Error ? cause.message : '加载项目会话失败')
    }).finally(() => { if (!disposed) setLoading(false) })
    return () => { disposed = true }
  }, [ready, projectId, flowId, urlSessionId, snapshot, scope, version])

  const session = ready && urlSessionId ? { projectId, flowId, sessionId: urlSessionId } : null
  React.useEffect(() => {
    if (session) useAiChatRuntimeStore.getState().activateSession(session.sessionId)
  }, [session?.sessionId, session?.projectId, session?.flowId])
  return {
    session,
    resolvedSessionId: ready && prepared?.scope === scope && prepared.snapshot === snapshot ? prepared.binding.sessionId : '',
    sessionsLoading: !ready || (!urlSessionId && loading),
    sessionsError: error,
    reloadSessions,
  }
}
