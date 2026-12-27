// 为聊天控制器回归用例建立并清理 React 宿主、项目、模型目录和运行态；仅隔离网络恢复与上传。
import React, { act } from 'react'
import { createRoot } from 'react-dom/client'
import { beforeEach, afterEach, vi } from 'vitest'
import { useAiChatDialogController } from './useAiChatDialogController'
import type { useCanvasChatSession } from './useCanvasChatSession'
import { useAiChatRuntimeStore } from '@/stores/chatRuntimeStore'
import { useCanvasModelCatalogStore } from '@/stores/canvasModelCatalogStore'
import { useUIStore } from '@/stores/uiStore'
import { useLiveChatRunStore } from '@/stores/liveChatRunStore'
import { useHomeChatEntryStore } from '@/stores/homeChatEntryStore'

vi.mock('./useChatRunRecovery', () => ({ useChatRunRecovery: () => ({ recover: vi.fn(), loading: false }) }))
vi.mock('@/lib/assets/mediaUploadService', () => ({ uploadMediaFiles: vi.fn() }))
vi.mock('@/components/toast', () => ({ toast: vi.fn(), toastController: { show: vi.fn() } }))
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

export const sessionId = 'materials-session'
export const chatHarness = {} as { root: ReturnType<typeof createRoot>; controller: ReturnType<typeof useAiChatDialogController> }
export const baseline = { chat: useAiChatRuntimeStore.getState(), catalog: useCanvasModelCatalogStore.getState(), ui: useUIStore.getState(), live: useLiveChatRunStore.getState() }

beforeEach(async () => {
  vi.clearAllMocks()
  useHomeChatEntryStore.setState({ entry: null })
  localStorage.clear()
  vi.stubGlobal('URL', class extends URL {
    static createObjectURL = vi.fn(() => 'blob:preview')
    static revokeObjectURL = vi.fn()
  })
  useUIStore.setState({ currentProject: { id: 'project' } as never, currentFlow: { ...baseline.ui.currentFlow, id: 'flow' } })
  useAiChatRuntimeStore.setState({ runtimeBySessionId: {}, runningSessionIds: {}, transitioning: false })
  useLiveChatRunStore.setState({ runsBySessionKey: {} })
  useAiChatRuntimeStore.getState().activateSession(sessionId)
  useAiChatRuntimeStore.getState().updateSessionRuntime(sessionId, current => ({ ...current, composerMode: 'video', draft: '生成视频' }))
  useCanvasModelCatalogStore.setState({ status: 'ready', config: null, response: { code: 200, message: '', data: { version: 'test', generated_at: '', models: [
    { id: 'frames', name: '首尾帧模型', node_type: 'video', description: '', require_face_audit: false, capabilities: {
      text: { name: '文生视频', show_in_chat: true, materials: {}, params: [] },
      frames: { name: '首尾帧', show_in_chat: true, materials: { image: { min: 1, max: 2 } }, params: [{ key: 'duration_seconds', name: "时长", default: 5, options: [{ name: 5, value: 5 }, { name: 10, value: 10 }] }] },
    } },
    { id: 'multi', name: '全能模型', node_type: 'video', description: '', require_face_audit: false, capabilities: {
      multi_reference_to_video: { name: '全能参考', show_in_chat: true, materials: { image: { min: 0, max: 4 }, video: { min: 0, max: 1 }, total: { min: 1, max: 4 } }, params: [] },
    } },
  ] } } })
  chatHarness.root = createRoot(document.createElement('div'))
  // 仅隔离历史网络恢复；上传引用、计数、模式选择和发送可用性都使用生产实现。
  function Harness() {
    chatHarness.controller = useAiChatDialogController({ session: { sessionId, projectId: 'project', flowId: 'flow' }, sessionsLoading: false } as ReturnType<typeof useCanvasChatSession>)
    return null
  }
  await act(async () => chatHarness.root.render(React.createElement(Harness)))
})

afterEach(async () => {
  await act(async () => chatHarness.root.unmount())
  useAiChatRuntimeStore.setState(baseline.chat)
  useCanvasModelCatalogStore.setState(baseline.catalog)
  useUIStore.setState(baseline.ui)
  useLiveChatRunStore.setState(baseline.live)
  vi.unstubAllGlobals()
  useHomeChatEntryStore.setState({ entry: null })
})

