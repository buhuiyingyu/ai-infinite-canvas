// 画布接管首页提交：串行等待本轮用户消息，校验引用后复用现有节点落图与保存。
import { getMemoryContext } from '@/api/memory'
import type { MuseHistoryPage } from '@/api/museChatProtocol'
import { useHomeChatEntryStore, type HomeChatEntry } from '@/stores/homeChatEntryStore'
import { useUIStore } from '@/stores/uiStore'
import { materializeChatReferenceNodes } from './chatReferencePreparation'
import { clearPendingChatSubmission, readChatRecoveryState } from './chatRunRecovery'
import { withChatWindowLock } from './chatWindowSync'
import { chatStorageKey } from './chatStorage'

// 等待下一次查询，同时释放取消监听，离开或超时时立即停止。
function waitForContext(signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(signal.reason); return }
    const cancel = () => { clearTimeout(timer); reject(signal.reason) }
    const timer = setTimeout(() => { signal.removeEventListener('abort', cancel); resolve() }, 1000)
    signal.addEventListener('abort', cancel, { once: true })
  })
}

// 只以最新页 activeRun 恢复运行；用户消息可能位于后续页，使用真实 runId 匹配。
export async function pollHomeChatContext(entry: HomeChatEntry, parentSignal: AbortSignal, isCurrent: () => boolean): Promise<MuseHistoryPage> {
  const controller = new AbortController()
  const abort = () => controller.abort(new DOMException('首页交接已取消', 'AbortError'))
  parentSignal.addEventListener('abort', abort, { once: true })
  if (parentSignal.aborted) abort()
  const unsubscribe = useHomeChatEntryStore.subscribe(state => { if (state.entry?.requestId !== entry.requestId) abort() })
  const timer = setTimeout(() => controller.abort(new Error('等待本轮对话记录超时，请重试同步')), 60000)
  try {
    while (!controller.signal.aborted && isCurrent()) {
      const first = await getMemoryContext({ sessionId: entry.sessionId }, controller.signal)
      let page = first
      const items = [...first.items]
      const seen = new Set<string>()
      while (!items.some(item => item.role === 'user' && item.id === entry.runId) && page.hasMore) {
        if (!isCurrent()) throw new DOMException('画布身份已改变', 'AbortError')
        if (!page.nextCursor || seen.has(page.nextCursor)) throw new Error('对话记录分页游标未推进')
        seen.add(page.nextCursor)
        page = await getMemoryContext({ sessionId: entry.sessionId, cursor: page.nextCursor }, controller.signal)
        items.push(...page.items.filter(item => !items.some(previous => previous.id === item.id)))
      }
      if (items.some(item => item.role === 'user' && item.id === entry.runId)) return { ...first, items, nextCursor: page.nextCursor, hasMore: page.hasMore }
      await waitForContext(controller.signal)
    }
    throw controller.signal.reason ?? new DOMException('画布身份已改变', 'AbortError')
  } catch (cause) {
    if (controller.signal.aborted) throw controller.signal.reason
    throw cause
  } finally {
    clearTimeout(timer); unsubscribe(); parentSignal.removeEventListener('abort', abort)
  }
}

// 接口确认消息后才落图；失败保留事务和标识，重试不重复插入或发送 Chat。
export async function materializeHomeChatEntry(entry: HomeChatEntry, page: MuseHistoryPage, isCurrent: () => boolean): Promise<void> {
  await withChatWindowLock(chatStorageKey('submit-lock', entry.sessionId), async () => {
    const current = () => isCurrent() && useHomeChatEntryStore.getState().entry?.requestId === entry.requestId
    if (!current()) throw new DOMException('首页交接已取消', 'AbortError')
    const user = page.items.find(item => item.role === 'user' && item.id === entry.runId)
    const pending = readChatRecoveryState(entry.sessionId).pendingSubmission
    if (!pending || pending.payload.requestId !== entry.requestId || pending.acceptedRunId !== entry.runId
      || pending.payload.projectId !== entry.projectId || pending.payload.flowId !== entry.flowId) throw new Error('首页提交快照与当前交接身份不匹配')
    if (!user || user.role !== 'user') throw new Error('尚未取得本轮用户消息')
    const refs = pending.payload.museRefs ?? []
    if (refs.length !== user.museRefs.length || refs.some(ref => !user.museRefs.some(item => item.id === ref.id && item.type === ref.type))) throw new Error('对话记录中的素材引用与本次提交不一致')
    const ui = useUIStore.getState()
    if (ui.currentProject?.id !== entry.projectId || ui.currentFlow.id !== entry.flowId) throw new Error('目标画布尚未就绪')
    materializeChatReferenceNodes(pending, { origin: 'restore' })
    if (pending.referenceNodes.length) {
      const save = (window as Window & { silentSaveProject?: () => Promise<void> }).silentSaveProject
      if (!save) throw new Error('画布保存尚未就绪，请重试同步')
      await save()
      if (!current()) throw new DOMException('首页交接已取消', 'AbortError')
      if (useUIStore.getState().isDirty) throw new Error('素材尚未保存完成，请重试同步')
    }
  })
}

// 历史已展示且素材已保存后消费交接；普通恢复继续管理 activeRun。
export function finishHomeChatEntry(entry: HomeChatEntry): void {
  if (useHomeChatEntryStore.getState().entry?.requestId !== entry.requestId) return
  clearPendingChatSubmission(entry.sessionId, entry.requestId)
  useHomeChatEntryStore.getState().clearEntry(entry.requestId)
}
