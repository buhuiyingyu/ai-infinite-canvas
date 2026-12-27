// 按会话 ID 保存输入、消息、引用和能力选择的运行态。
import { create } from 'zustand'
import type { SelectedSkill } from '@/page/components/skills/skillSelection'
import { canUseSkillMode } from '@/page/components/skills/skillSelection'
import type { CanvasModelParameterValue } from '@/api/canvasModels'
import type { ChatReferenceMedia } from '@/page/canvaspage/chat/ChatAttachments'
import type { MuseRef } from '@/api/museChatProtocol'
import type { ChatMention } from '@/page/canvaspage/chat/museRefs'
import type { AttachedDoc } from '@/page/canvaspage/chat/attachedDocs'
export type ChatRole = 'assistant' | 'user'
export type ChatConnectionPhase = 'offline' | 'reconnecting' | 'syncing' | 'failed' | 'uncertain'

export type ChatMessage = {
  id: string
  // 助手消息首次从历史载入时为 true，仅用于本窗口的详情初始开合。
  fromHistory?: boolean
  // 仅本窗口的提交展示，不写入 HTTP、消息 parts 或画布保存包。
  submission?: import('@/page/canvaspage/chat/chatSubmissionState').ChatSubmissionState
  runId?: string
  index?: number
  messageStatus?: import('@/api/museChatProtocol').MuseMessageStatus
  parts?: import('@/page/canvaspage/chat/museMessageParts').ChatPart[]
  // 本窗口已接纳的审核事件身份；只用于去重，不发往接口或写回素材登记字段。
  assetAuditEventIds?: string[]
  museAssets?: Record<string, unknown>[]
  waiting?: boolean
  skillRefs?: import('@/api/skillRef').SkillRef[]
  skills?: Array<{ key: string; name: string }>
  role: ChatRole
  content: string
  ts: string
  notice?: string
  error?: string
  phase?: 'thinking' | 'final'
  assets?: Array<{ title: string; url: string; textContent?: string; nodeId?: string; thumbnailUrl?: string; mediaType?: ChatReferenceMedia['kind']; isAssetRegistered?: boolean; auditStatus?: 'PROCESSING' | 'SUCCESS' | 'FAILED' }>
  // muse_canvas 用户消息的引用，用来把 @ 渲染成标签。
  museRefs?: MuseRef[]
}

export type ChatSelectableSkill = SelectedSkill
// 会话只保留转换节点引用；主体业务 ID 仅在主体库请求转换时使用。
export type ChatSelectedEntity = { reference: ChatReferenceMedia }

export type ChatComposerSelection = { modelId: string; capabilityKey: string; values: Record<string, CanvasModelParameterValue> }
export type ChatSessionRuntimeState = {
  composerMode: 'image' | 'video' | 'agent'
  composerSelections: Record<'image' | 'video', ChatComposerSelection>
  // 首页回填后的素材基线，只阻止初始化覆盖；素材变化或手选后清除，不保存配置快照。
  composerSelectionBaseline?: { mode: 'image' | 'video'; materialSignature: string }

  draft: string
  messages: ChatMessage[]
  // 勾选和文本修改来源仅属于当前窗口；服务端版本与动作决定是否仍可使用。
  checklistSelections?: Record<string, string[]>
  checklistSource?: { checklistId: string; version: number; messageId: string }
  // 当前会话最新错误原文；仅供消息列表展示，不写入接口或持久化，下一次发送或答卡受理后清除。
  errorNotice?: string
  // 仅当前窗口的连接提示；正常连接和空闲时无值，和服务端业务错误独立。
  connectionPhase?: ChatConnectionPhase
  selectedSkills: ChatSelectableSkill[]
  // 每次首页提交递增，淘汰旧游标发出的迟到页；不持久化。
  historyRevision: number
  historyNextCursor: string | null
  historyHasMore: boolean
  manualReferences: ChatReferenceMedia[]
  selectedEntities: ChatSelectedEntity[]
  attachedDocs: AttachedDoc[]
  // muse_canvas 输入框里的 @（位置随输入编辑重算）。
  museMentions: ChatMention[]
}

// 创建会话的初始运行态，包含输入、消息、附件和 @ 引用。
export function createEmptyChatSessionRuntime(): ChatSessionRuntimeState {
  return {
    composerMode: 'video',
    composerSelections: { image: { modelId: '', capabilityKey: '', values: {} }, video: { modelId: '', capabilityKey: '', values: {} } },
    draft: '',
    messages: [],
    selectedSkills: [],
    historyRevision: 0, historyNextCursor: null, historyHasMore: false,
    manualReferences: [],
    selectedEntities: [],
    attachedDocs: [],
    museMentions: [],
  }
}

// 当前窗口只保留一个会话的输入与消息；刷新、离开画布均不恢复未发送内容。
type AiChatRuntimeStore = {
  currentSessionId: string
  runtimeBySessionId: Record<string, ChatSessionRuntimeState>
  runningSessionIds: Record<string, boolean>
  transitioning: boolean
  activateSession: (sessionId: string) => void
  clearCurrentSession: () => void
  setRunning: (sessionId: string, running: boolean) => void
  updateSessionRuntime: (sessionId: string, updater: (current: ChatSessionRuntimeState) => ChatSessionRuntimeState) => void
}

// 维护单会话输入与运行锁，会话身份由字典键提供。
export const useAiChatRuntimeStore = create<AiChatRuntimeStore>((set) => ({
  currentSessionId: '', runtimeBySessionId: {}, runningSessionIds: {}, transitioning: false,
  // 同一绑定重新查询不清空输入；首次进入或身份变更由加载 Hook 明确初始化。
  activateSession: (sessionId) => set(state => state.currentSessionId === sessionId ? state : ({
    currentSessionId: sessionId, runtimeBySessionId: { [sessionId]: createEmptyChatSessionRuntime() }, runningSessionIds: {},
  })),
  // 只清理当前窗口内存，不取消后台任务或删除事务记录。
  clearCurrentSession: () => set({ currentSessionId: '', runtimeBySessionId: {}, runningSessionIds: {}, transitioning: false }),
  // 锁仅作用于发起时会话，迟到回调不能创建另一会话的状态。
  setRunning: (sessionId, running) => set(state => {
    if (!state.runtimeBySessionId[sessionId]) return state
    const runningSessionIds = { ...state.runningSessionIds }
    if (running) runningSessionIds[sessionId] = true
    else delete runningSessionIds[sessionId]
    return { runningSessionIds }
  }),
  // 输入与消息直接更新内存；不持久化、不跨窗口复制输入，不复活已离开的会话。
  updateSessionRuntime: (sessionId, updater) => set(state => {
    const current = state.runtimeBySessionId[sessionId]
    if (!current) return state
    const next = updater(current)
    return next === current ? state : { runtimeBySessionId: { ...state.runtimeBySessionId, [sessionId]: next } }
  }),
}))

// 发送与 Skill 操作实时读取会话锁，避免依赖上一帧的按钮状态。
export function isChatInputLocked(sessionId: string): boolean {
  const state = useAiChatRuntimeStore.getState()
  return !sessionId || state.transitioning || Boolean(state.runningSessionIds[sessionId])
}

// 使用后端 disabled 拒绝灰项；所有模式只保留新选的一个 Skill，媒体不兼容时切到 Agent。
export function selectChatSkill(runtime: ChatSessionRuntimeState, skill: ChatSelectableSkill): ChatSessionRuntimeState {
  if (skill.disabled) return runtime
  if (runtime.composerMode !== 'agent') return { ...runtime, composerMode: canUseSkillMode(runtime.composerMode, [skill]) ? runtime.composerMode : 'agent', selectedSkills: [skill] }
  return { ...runtime, selectedSkills: [skill] }
}
