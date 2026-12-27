// 画布配置晚于历史就绪时补做清单同步，订阅仅服务当前会话的节点生命周期。
import { useEffect } from 'react'
import { useRFStore } from '@/stores/canvasStore'
import { useAiChatRuntimeStore, type ChatMessage } from '@/stores/chatRuntimeStore'
import { useCanvasModelCatalogStore } from '@/stores/canvasModelCatalogStore'
import { useUIStore } from '@/stores/uiStore'
import { checklistSelectionKey, isChecklistActionable, latestChecklists, selectedChecklistItems } from './chatChecklistState'
import { observeChecklistNodes, syncGenerationChecklists } from './chatChecklistCanvas'
import { showChatError } from './chatErrorPresentation'
import { findBlockingChatCancellation, useChatCancellations } from './chatCancellationState'
// 配置就绪后补首次落位；仅当前取消暂停补位，接口恢复后继续观察真实节点状态。
export function useChatChecklistCanvas(messages: ChatMessage[], sessionId: string, projectId: string, flowId: string): void {
  const templates = useCanvasModelCatalogStore(state => state.templates)
  const config = useCanvasModelCatalogStore(state => state.config)
  const response = useCanvasModelCatalogStore(state => state.response)
  const nodes = useRFStore(state => state.nodes)
  const edges = useRFStore(state => state.edges)
  const ready = useUIStore(state => !state.pendingInitialView && !state.viewOnly)
  const cancellations = useChatCancellations(sessionId)
  useEffect(() => {
    if (!templates || !config || !response || !ready || !sessionId) return
    try { syncGenerationChecklists(messages.filter(message => !findBlockingChatCancellation(sessionId, message.runId)).flatMap(message => message.parts ?? []), { canvasProjectId: projectId, canvasFlowId: flowId, origin: 'restore' }) }
    catch (error) { showChatError(sessionId, error instanceof Error ? error.message : '生成清单落位失败') }
  }, [messages, templates, config, response, ready, sessionId, projectId, flowId, cancellations])
  useEffect(() => {
    if (!templates || !config || !response || !ready || !sessionId) return
    try {
      const pending = latestChecklists(messages).filter(isChecklistActionable)
      observeChecklistNodes(projectId, flowId, pending)
      const store = useAiChatRuntimeStore.getState(), runtime = store.runtimeBySessionId[sessionId]
      if (!runtime) return
      const selections = { ...runtime.checklistSelections }
      let changed = false
      for (const card of pending) {
        const key = checklistSelectionKey(card), selected = selectedChecklistItems(card, runtime)
        const previous = selections[key] ?? card.selected_item_ids
        if (JSON.stringify(previous) !== JSON.stringify(selected)) { selections[key] = selected; changed = true }
      }
      if (changed) store.updateSessionRuntime(sessionId, current => ({ ...current, checklistSelections: selections }))
    } catch (error) { showChatError(sessionId, error instanceof Error ? error.message : '清单节点状态同步失败') }
  }, [nodes, edges, messages, templates, config, response, ready, sessionId, projectId, flowId])
}
