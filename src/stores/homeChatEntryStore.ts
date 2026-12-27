// 首页提交到画布的单次交接，仅保存在当前窗口内存；刷新不会恢复此标识。
import { create } from 'zustand'
import { useAuth } from './authStore'
import { useAiChatRuntimeStore, type ChatComposerSelection } from './chatRuntimeStore'

export type HomeChatComposerSnapshot = { mode: 'agent' } | { mode: 'image' | 'video'; selection: ChatComposerSelection }

export type HomeChatEntry = {
  projectId: string
  flowId: string
  sessionId: string
  requestId: string
  runId: string
  composer?: HomeChatComposerSnapshot
}

type State = {
  entry: HomeChatEntry | null
  setEntry: (entry: HomeChatEntry) => void
  clearEntry: (requestId: string) => void
  applyComposer: (projectId: string, flowId: string, sessionId: string, materialSignature: string) => boolean
}

// 交接身份用于恢复事务；配置成功写入目标运行态后立即删除，不能等待历史同步才消费。
export const useHomeChatEntryStore = create<State>((set, get) => ({
  entry: null,
  // 仅匹配 Chat initial 后写入，不从 URL 或持久化事务重建。
  setEntry: entry => set({ entry }),
  // 晚到回调只能消费自己的交接，不能清理后来提交的身份。
  clearEntry: requestId => set(state => state.entry?.requestId === requestId ? { entry: null } : state),
  // 只向已激活的目标会话回填配置；返回是否成功，供界面展开，失败不消费。
  applyComposer: (projectId, flowId, sessionId, materialSignature) => {
    const entry = get().entry
    const runtime = useAiChatRuntimeStore.getState()
    if (!entry?.composer || entry.projectId !== projectId || entry.flowId !== flowId || entry.sessionId !== sessionId
      || runtime.currentSessionId !== sessionId || !runtime.runtimeBySessionId[sessionId]) return false
    const composer = entry.composer
    runtime.updateSessionRuntime(sessionId, current => ({ ...current, composerMode: composer.mode,
      ...(composer.mode === 'agent' ? { composerSelectionBaseline: undefined } : {
        composerSelections: { ...current.composerSelections, [composer.mode]: structuredClone(composer.selection) },
        composerSelectionBaseline: { mode: composer.mode, materialSignature },
      }),
    }))
    // 只移除本次配置，不中断仍使用 requestId/runId 的历史同步、落图与重试。
    set(state => {
      if (state.entry !== entry) return state
      const { composer: consumed, ...remaining } = entry
      return { entry: remaining }
    })
    return true
  },
}))

// 用户或租户切换立即清理交接，Token 的正常刷新不影响当前任务。
useAuth.subscribe((state, previous) => {
  if (state.user?.id !== previous.user?.id || state.user?.tenant_id !== previous.user?.tenant_id || state.sessionVersion !== previous.sessionVersion) {
    const entry = useHomeChatEntryStore.getState().entry
    if (entry) useHomeChatEntryStore.getState().clearEntry(entry.requestId)
  }
})
