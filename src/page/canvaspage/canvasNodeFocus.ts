// 新增节点的临时视口请求；事件只在当前页面流转，不进入节点、历史或保存数据。
import { useUIStore } from '@/stores/uiStore'
import type { CanvasPlacement, CanvasPlacementSequence } from './canvasPlacement'
import type { XY } from './utils/nodeBounds'

let interactionVersion = 0
// 记录本页交互，供异步选区和显式使用原定位规则的操作判断用户是否已接管。
export function markCanvasInteraction(): void { interactionVersion++ }
// 保存操作发起时的交互计数，供异步提交时比较。
export function captureCanvasInteraction(): number { return interactionVersion }

export const CANVAS_NODE_FOCUS_EVENT = 'tc:canvas-node-focus'
// 预览解码且外框完成高度过渡后，从节点内部冒泡到所属画布。
export const CANVAS_MEDIA_READY_EVENT = 'tc:canvas-media-ready'
// 新增操作的浏览器上下文；来源与画布归属不进入节点或任务日志。
export type CanvasNodeInsertion = {
  origin?: 'create' | 'restore'
  canvasProjectId?: string | null
  canvasFlowId?: string | null
  replacedId?: string
  placement?: CanvasPlacement
  interactionVersion?: number
  focusBatch?: object
  showAll?: boolean
  batch?: { anchor: XY; inputIds: string[]; sourceId?: string; sourceIds?: string[]; sequence?: CanvasPlacementSequence }
}
export type CanvasNodeFocusRequest = {
  projectId: string | null | undefined
  flowId: string | null | undefined
  ids: string[]
  replacedId?: string
  deferred?: boolean
  focusBatch?: object
  showAll?: boolean
}

type PendingFocusBatch = { ids: Set<string>; depth: number; context: CanvasNodeInsertion }
const pendingFocusBatches = new WeakMap<object, PendingFocusBatch>()

// 同一轮的清单和任务优先沿用显式聚焦批次，其次沿用落图批次。都没有时由发起方持有新身份。
export function resolveCanvasFocusBatch(context?: CanvasNodeInsertion): object {
  return context?.focusBatch ?? context?.batch ?? {}
}

// 显式收集一次新增的全部身份。只有调用方未提供任何批次时才把新身份写回上下文。
// 嵌套批次在最外层同步提交后统一通知，保留发起时的画布归属。
export function beginCanvasNodeFocusBatch(context: CanvasNodeInsertion): () => void {
  const batch = resolveCanvasFocusBatch(context)
  if (!context.focusBatch && !context.batch) context.focusBatch = batch
  const ui = useUIStore.getState()
  const pending = pendingFocusBatches.get(batch) ?? { ids: new Set<string>(), depth: 0,
    context: { canvasProjectId: ui.currentProject?.id, canvasFlowId: ui.currentFlow.id, ...context,
      origin: 'create', focusBatch: batch, interactionVersion: context.interactionVersion ?? captureCanvasInteraction() } }
  pending.depth += 1
  pendingFocusBatches.set(batch, pending)
  let ended = false
  return () => {
    if (ended) return
    ended = true
    if (--pending.depth) return
    pendingFocusBatches.delete(batch)
    requestCanvasNodeFocus([...pending.ids], pending.context)
  }
}

// 校验来源及画布后提交本次目标；初始化期间实时新增及占位替换由画布排队，恢复仍不触发。
export function requestCanvasNodeFocus(ids: string[], context: CanvasNodeInsertion = {}): void {
  if (typeof window === 'undefined' || !ids.length) return
  const ui = useUIStore.getState()
  if (context.origin === 'restore' || ui.viewOnly || (ui.pendingInitialView && context.showAll === false && !context.replacedId)) return
  if ('canvasProjectId' in context && context.canvasProjectId !== ui.currentProject?.id) return
  if ('canvasFlowId' in context && context.canvasFlowId !== ui.currentFlow.id) return
  const batch = context.focusBatch ?? context.batch
  const pending = batch && pendingFocusBatches.get(batch)
  if (pending) {
    if (!context.replacedId || pending.ids.delete(context.replacedId)) ids.forEach(id => pending.ids.add(id))
    // 替换事件仍更新已发通知的身份链；待发批次只在结束时提交一次完整的新节点集合。
    if (!context.replacedId) return
  }
  // 一个占位展开为多个结果时有额外节点落图，仍需完整展示本批。
  const showAll = context.showAll ?? (context.replacedId === undefined || ids.length > 1)
  window.dispatchEvent(new CustomEvent<CanvasNodeFocusRequest>(CANVAS_NODE_FOCUS_EVENT, {
    detail: { projectId: ui.currentProject?.id, flowId: ui.currentFlow.id, ids, replacedId: context.replacedId,
      focusBatch: batch, showAll,
      // 新增以落图为准，排队后仍可打断。快速替换沿用占位的排队请求。
      deferred: !showAll && !context.replacedId && context.interactionVersion !== undefined && context.interactionVersion !== interactionVersion },
  }))
}
