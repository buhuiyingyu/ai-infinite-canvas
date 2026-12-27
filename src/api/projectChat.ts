// 将 AC 全量目录映射为页面绑定，并在空会话时申请、幂等绑定 BFF 会话。
import { bindFlowSession, getAcProjectDetail, type FlowSessionBindRequest } from './projects'
import { createMuseCanvasSession } from './chat'
import { createUuidV7 } from '@/lib/uuid'
import { useAuth } from '@/stores/authStore'
import type { ProjectDto } from './types'

export type ProjectChatCanvas = { id: string; sessions: Array<{ id: string }> }
export type ProjectChatDetail = ProjectDto & { canvases: ProjectChatCanvas[] }
export type CanvasChatSession = { sessionId: string; projectId: string; flowId: string }

// 绑定标识必须来自接口；拒绝空白标识，避免不同写法映射到同一会话。
function requireId(value: unknown, label: string): asserts value is string {
  if (typeof value !== 'string' || !value.trim() || value !== value.trim()) throw new Error(`${label}无效`)
}

// 保留目录顺序并校验项目、画布和会话身份。
export function validateProjectChatDetail(value: unknown, expectedProjectId?: string): ProjectChatDetail {
  const detail = value as ProjectChatDetail | null
  if (!detail || typeof detail !== 'object') throw new Error('项目响应无效')
  requireId(detail.id, '项目 ID')
  if (expectedProjectId && detail.id !== expectedProjectId) throw new Error('项目响应与请求不匹配')
  if (!Array.isArray(detail.canvases)) throw new Error('项目响应缺少画布绑定列表')
  const canvasIds = new Set<string>()
  for (const canvas of detail.canvases) {
    if (!canvas || typeof canvas !== 'object') throw new Error('画布绑定无效')
    requireId(canvas.id, '画布 ID')
    if (canvasIds.has(canvas.id)) throw new Error('项目包含重复画布 ID')
    canvasIds.add(canvas.id)
    if (!Array.isArray(canvas.sessions)) throw new Error('画布响应缺少会话绑定列表')
    const sessionIds = new Set<string>()
    for (const session of canvas.sessions) {
      if (!session || typeof session !== 'object') throw new Error('会话绑定无效')
      requireId(session.id, '会话 ID')
      if (sessionIds.has(session.id)) throw new Error('画布包含重复会话 ID')
      sessionIds.add(session.id)
    }
  }
  return detail
}

type PendingBinding = { body?: FlowSessionBindRequest; result?: CanvasChatSession; promise?: Promise<CanvasChatSession> }
const pendingBindings = new Map<string, PendingBinding>()

// 校验并复用已绑定会话；空目录只申请一次，失败保留会话与操作 ID，并发共用绑定请求，不落盘。
export async function ensureProjectChatSession(project: Pick<ProjectChatDetail, 'id' | 'canvases'>, flowId?: string): Promise<CanvasChatSession> {
  validateProjectChatDetail(project)
  const canvas = flowId ? project.canvases.find(item => item.id === flowId) : project.canvases[0]
  if (!canvas) throw new Error('项目缺少当前画布，请重新加载项目')
  // 会话按 Mongo _id 倒序返回，第一项即最新会话，无需再次校验和查找画布。
  if (canvas.sessions.length) return { projectId: project.id, flowId: canvas.id, sessionId: canvas.sessions[0].id }
  const key = JSON.stringify([project.id, canvas.id])
  const pending = pendingBindings.get(key) ?? {}
  pendingBindings.set(key, pending)
  if (pending.result) return pending.result
  if (!pending.promise) {
    pending.promise = (async () => {
      try {
        if (!pending.body) pending.body = { operationId: createUuidV7(), sessionId: await createMuseCanvasSession() }
        // 申请期间退出登录时不能继续替新身份绑定旧请求。
        if (pendingBindings.get(key) !== pending) throw new Error('登录身份已变化，请重新打开项目')
        const receipt = await bindFlowSession(canvas.id, pending.body)
        if (receipt.flowId !== canvas.id || receipt.sessionId !== pending.body.sessionId || receipt.operationId !== pending.body.operationId) {
          throw new Error('会话绑定回执与请求不匹配')
        }
        if (pendingBindings.get(key) !== pending) throw new Error('登录身份已变化，请重新打开项目')
        return pending.result = { projectId: project.id, flowId: canvas.id, sessionId: receipt.sessionId }
      } catch (cause) {
        throw new Error(`会话准备失败，请重试（已取得的会话将继续绑定）：${cause instanceof Error ? cause.message : '请求失败'}`)
      } finally {
        pending.promise = undefined
      }
    })()
  }
  return pending.promise
}

// 读取 AC 详情，直接保留项目 version，只投影画布和会话目录。
export async function getProjectChatDetail(projectId: string, signal?: AbortSignal): Promise<ProjectChatDetail> {
  requireId(projectId, '项目 ID')
  const project = await getAcProjectDetail(projectId, signal)
  return validateProjectChatDetail({ ...project, canvases: project.flows.items.map(flow => ({
    id: flow.flowId, sessions: flow.sessions.items.map(session => ({ id: session.sessionId })),
  })) }, projectId)
}

// 身份切换后丢弃上一个用户的内存重试上下文。
useAuth.subscribe((state, previous) => {
  if (state.user?.id !== previous.user?.id || state.user?.tenant_id !== previous.user?.tenant_id || state.sessionVersion !== previous.sessionVersion) pendingBindings.clear()
})
