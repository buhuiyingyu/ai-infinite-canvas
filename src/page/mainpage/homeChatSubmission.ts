// 首页准备项目与会话、冻结 Chat 请求并等待明确受理；不在首页修改画布节点。
import { createProjectForStudio } from '@/lib/projects/projectService'
import { fetchAcCanvasSnapshot } from '@/api/flows'
import { ensureProjectChatSession, type CanvasChatSession } from '@/api/projectChat'
import { agentsChatStream } from '@/api/chat'
import type { MuseChatRequest } from '@/api/museChatProtocol'
import type { ChatSessionRuntimeState } from '@/stores/chatRuntimeStore'
import type { ChatReferenceMedia } from '@/page/canvaspage/chat/ChatAttachments'
import { planChatReferenceNodes, resolveChatNodeMentions } from '@/page/canvaspage/chat/chatReferencePreparation'
import { buildChatSendRequestPayload } from '@/page/canvaspage/chat/chatSendRequest'
import { buildChatGenerationOptions } from '@/page/canvaspage/chat/chatGenerationOptions'
import { buildMuseRefs } from '@/page/canvaspage/chat/museRefs'
import { useCanvasModelCatalogStore } from '@/stores/canvasModelCatalogStore'
import type { GraphNode } from '@/page/canvaspage/graphDocument'
import { writeActiveChatRunPointer } from '@/page/canvaspage/chat/chatRunRecovery'
import type { HomeChatEntry, HomeChatComposerSnapshot } from '@/stores/homeChatEntryStore'

export type HomeProjectProgress = { operationId: string; name: string; project?: { projectId: string; flowId: string }; session?: CanvasChatSession; canvasName?: string }

// 上传和发送共用成功身份；会话准备失败重试仍进入同一项目。
export async function ensureHomeChatSession(progress: HomeProjectProgress): Promise<CanvasChatSession> {
  if (progress.session) return progress.session
  progress.project ??= await createProjectForStudio({ operationId: progress.operationId, name: progress.name })
  const snapshot = await fetchAcCanvasSnapshot(progress.project.flowId)
  if (snapshot.projectData.id !== progress.project.projectId || !Array.isArray(snapshot.sessionList)) throw new Error('项目画布与会话目录不匹配')
  progress.canvasName = snapshot.name
  return progress.session = await ensureProjectChatSession({ id: progress.project.projectId, canvases: [{
    id: progress.project.flowId, sessions: snapshot.sessionList.map(item => ({ id: item.sessionId })),
  }] }, progress.project.flowId)
}

// 首页引用投影以空画布为基准，Entity 直接发送完整转换节点，不检查旧主体容器。
export function prepareHomeChatRequest(runtime: ChatSessionRuntimeState, media: ChatReferenceMedia[], session: CanvasChatSession, requestId: string) {
  const plan = planChatReferenceNodes(media, [], [])
  const payload = buildChatSendRequestPayload({ requestText: runtime.draft, selectedSkills: runtime.selectedSkills,
    requestSessionKey: session.sessionId, currentProjectId: session.projectId, currentFlowId: session.flowId, userMessageId: requestId })
  payload.museMode = runtime.composerMode
  const selection = runtime.composerSelections[runtime.composerMode === 'image' ? 'image' : 'video']
  const model = useCanvasModelCatalogStore.getState().response?.data.models.find(item => item.id === selection.modelId && item.node_type === runtime.composerMode)
  payload.generationOptions = buildChatGenerationOptions(runtime.composerMode, model, selection.capabilityKey, selection.values, selection.modelId)
  const mentions = resolveChatNodeMentions(runtime.museMentions, plan.sourceNodeIds)
  payload.museRefs = buildMuseRefs({ prompt: payload.prompt, offset: 0, mentions, assets: plan.refs })
  payload.museAssets = media.map(item => {
    if (item.kind !== 'entity') {
      if (!item.uploadResult) throw new Error('上传素材缺少完整上传回执')
      return item.uploadResult
    }
    const id = plan.sourceNodeIds.get(`upload:${item.key}`)
    const node = plan.nodes.find(node => node.id === id)?.data.graphNode as GraphNode | undefined
    return node!
  })
  const composer: HomeChatComposerSnapshot = runtime.composerMode === 'agent' ? { mode: 'agent' }
    : { mode: runtime.composerMode, selection: structuredClone(selection) }
  return { payload, referenceNodes: plan.nodes, composer }
}

// HTTP 200 不代表受理；只有匹配 requestId 的 initial 才产生画布交接标识。
export async function acceptHomeChat(payload: MuseChatRequest, signal: AbortSignal): Promise<HomeChatEntry> {
  const controller = new AbortController()
  const abort = () => controller.abort()
  signal.addEventListener('abort', abort, { once: true })
  if (signal.aborted) controller.abort()
  let stop: (() => void) | undefined
  let settled = false
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await new Promise<HomeChatEntry>((resolve, reject) => {
      // 超时保留原 requestId，不能把“可能已受理”变成新请求重发。
      timer = setTimeout(() => { reject(new Error('Chat 受理状态暂未确认，请重试原请求')); controller.abort() }, 30000)
      controller.signal.addEventListener('abort', () => reject(new DOMException('提交已取消', 'AbortError')), { once: true })
      void agentsChatStream(payload, {
        onEvent: event => {
          if (settled || controller.signal.aborted) return
          if (event.event === 'initial') {
            if (event.data.request_id !== payload.requestId) { reject(new Error('Chat 受理身份与本次请求不匹配')); controller.abort(); return }
            const entry = { projectId: payload.projectId, flowId: payload.flowId, sessionId: payload.sessionId, requestId: payload.requestId, runId: event.data.run_id }
            try {
              writeActiveChatRunPointer({ sessionKey: entry.sessionId, runId: entry.runId, requestId: entry.requestId,
                canvasProjectId: entry.projectId, canvasFlowId: entry.flowId, updatedAt: Date.now() })
              settled = true
              resolve(entry)
            } catch (cause) { reject(cause) }
          } else if (event.event === 'error' || event.event === 'done') reject(new Error('Chat 未返回本次请求的受理身份'))
        },
        onError: reject,
      }, controller.signal).then(close => { stop = close; if (controller.signal.aborted) close() }, reject)
    })
  } finally {
    clearTimeout(timer); controller.abort(); stop?.(); signal.removeEventListener('abort', abort)
  }
}
