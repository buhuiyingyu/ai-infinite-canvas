// 合并同时落图的新增节点，可见时统一居中缩放，保留手动定位和用户打断。
import { canvasScreenRect, waitForCanvasVisibility } from './canvasViewport'
import { newNodeFocusViewport } from './canvasFocusViewport'
import { toastController } from '@/components/toast'
import { createElement, useEffect, type RefObject } from 'react'
import { useReactFlow, type Viewport } from '@xyflow/react'
import { useRFStore } from '@/stores/canvasStore'
import { useUIStore } from '@/stores/uiStore'
import { CANVAS_MEDIA_READY_EVENT, CANVAS_NODE_FOCUS_EVENT, markCanvasInteraction, type CanvasNodeFocusRequest } from './canvasNodeFocus'
import { createCanvasFocusDisplay } from './canvasFocusDisplay'
import { createCanvasFocusQueue } from './canvasFocusQueue'

// 聊天抽屉挂在 Portal 中，输入和滚动不代表接管画布镜头。
function isChatInteraction(event: Event): boolean {
  return event.target instanceof Element && Boolean(event.target.closest('.tc-ai-chat, .tc-ai-chat--expanded'))
}

// 协调视口等待、动画和用户接管，新增队列与媒体测量共用本次监听的生命周期。
export function useNewNodeFocus(rootRef: RefObject<HTMLDivElement | null>): void {
  // React Flow 初始化时会更换实例包装对象，依赖稳定方法以保留初始化期间的请求。
  const { getViewport, setViewport, getInternalNode } = useReactFlow()
  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    const display = createCanvasFocusDisplay()
    const queue = createCanvasFocusQueue(display, clearPending)
    const { ids, pendingBatches, consumedBatches } = queue
    let displayedBatches: object[] = []
    let mediaFrame = 0
    let pendingShowAll = false
    let timer: ReturnType<typeof setTimeout> | undefined
    let frame = 0
    let generation = 0
    let animating = false
    let pointerDown = false
    let stopWaiting: (() => void) | undefined

    // 清空排队状态。删除目标时只撤销当前等待，用户主动打断才停止本批后续自动展示。
    function clearPending() {
      stopWaiting?.()
      stopWaiting = undefined
      pendingBatches.clear()
      pendingShowAll = false
      ids.clear()
      clearTimeout(timer)
      timer = undefined
      cancelAnimationFrame(frame)
      frame = 0
    }

    // 镜头交给新批次或用户后，迟到的结果不能再把视口拉回去。
    const clearDisplayed = () => {
      cancelAnimationFrame(mediaFrame)
      mediaFrame = 0
    display.clear()
      displayedBatches = []
    }

    // 主动取消后不补播，同时中止正在执行的视口动画。
    const cancel = () => {
      generation += 1
      pendingBatches.forEach(batch => consumedBatches.add(batch))
      displayedBatches.forEach(batch => consumedBatches.add(batch))
      clearDisplayed()
      clearPending()
      if (animating) void setViewport(getViewport(), { duration: 0 })
      animating = false
    }

    // 点击提示时重查本批后续到达的成员，和自动聚焦共用测量及缩放流程。
    const notify = (targetIds: Set<string>, batches: object[], showAll: boolean) => {
      const ui = useUIStore.getState()
      const projectId = ui.currentProject?.id, flowId = ui.currentFlow.id
      toastController.show({ id: 'canvas-new-nodes', message: `已添加 ${targetIds.size} 个节点`,
        action: createElement('button', { onClick: () => {
          const current = useUIStore.getState()
          if (current.currentProject?.id !== projectId || current.currentFlow.id !== flowId) return
          const latest = queue.latestTargets(targetIds, batches)
          cancel()
          queue.resolveIds(latest).forEach(id => ids.add(id))
          pendingShowAll = showAll
          focus()
        } }, showAll ? (targetIds.size > 1 ? '查看本批全部' : '查看全部') : '定位') })
    }

    // 复用同一个可见性监听，恢复后优先处理新批次，避免旧结果先抢一次镜头。
    const waitForView = () => {
      stopWaiting ??= waitForCanvasVisibility(root, () => {
        stopWaiting?.()
        stopWaiting = undefined
        if (ids.size) scheduleFocus()
        else checkMedia()
      })
    }

    // 取相对画布的可用区域，只有实际挤占宽度的展开聊天才收窄单卡左右留白。
    const viewArea = () => {
      const host = root.getBoundingClientRect()
      const screen = document.hidden ? null : canvasScreenRect(host)
      return screen && {
        rect: { ...screen, x: screen.x - host.left, y: screen.y - host.top },
        chatExpanded: screen.w < host.width && Boolean(document.querySelector('.tc-ai-chat--expanded')),
      }
    }

    // 同帧解码合并检查，首轮平移结束后再读镜头。使用真实外框，避免读取到过渡中的旧测量值。
    const checkMedia = () => {
      mediaFrame = 0
      if (!display.hasReadyMedia || animating || ids.size || pointerDown) return
      const area = viewArea()
      if (!area) { waitForView(); return }
      const state = useRFStore.getState()
      const targets = display.measureMedia(state.nodes)
      if (!targets.length) return
      const { viewport } = newNodeFocusViewport(state.nodes, targets, area.rect, getViewport(), undefined, true,
        { chatExpanded: area.chatExpanded, onlyIfClipped: true })
      if (viewport) moveTo(viewport)
    }

    // 媒体就绪与动画完成共用同一帧检查，等待中的动画结束前不读取过渡尺寸。
    const scheduleMediaCheck = () => {
      if (display.hasReadyMedia && !mediaFrame && !animating) mediaFrame = requestAnimationFrame(checkMedia)
    }

    // 监听当前画布内图片或视频封面的最终布局，按 Job 身份过滤重试和旧结果。
    const mediaReady = (event: Event) => {
      if (display.acceptMedia(event)) scheduleMediaCheck()
    }

    // 只有当前动画可完成待处理的补适配；用户接管或新动画会使旧回调失效。
    const moveTo = (viewport: Viewport, onUnavailable?: () => void) => {
      const token = ++generation
      animating = true
      void setViewport(viewport, { duration: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : 250 })
        .then(applied => {
          if (token !== generation) return
          animating = false
          if (!applied) onUnavailable?.()
          else scheduleMediaCheck()
        })
    }

    // 用本帧节点索引核对可见目标并计算视口，下一帧测量重试时重新读取，初始整图适配完成前始终保留最新的占位替换关系。
    const focus = (attempt = 0) => {
      frame = 0
      timer = undefined
      queue.forgetRemoved()
      if (!ids.size) return
      const ui = useUIStore.getState()
      if (ui.viewOnly) { cancel(); return }
      if (ui.pendingInitialView || pointerDown) return
      const area = viewArea()
      if (!area) {
        if (pendingShowAll) waitForView()
        else cancel()
        return
      }
      const state = useRFStore.getState()
      const byId = new Map(state.nodes.map(node => [node.id, node]))
      const visible = queue.visibleTargets(byId, pendingShowAll)
      if (!visible) { clearPending(); return }
      const { targetIds, targets } = visible
      if (attempt < 12 && targets.some(node => !getInternalNode(node.id)?.measured?.width)) {
        frame = requestAnimationFrame(() => focus(attempt + 1))
        return
      }
      const batches = [...pendingBatches], showAll = pendingShowAll
      // 同批可能继续落图，只有增加了目标才需要连同前面的节点一起展示。
      if (!showAll) pendingBatches.forEach(batch => consumedBatches.add(batch))
      clearPending()
      const edge = !showAll && targets.length === 1 ? state.edges.find(edge => edge.source === targets[0].id || edge.target === targets[0].id) : undefined
      const related = edge && byId.get(edge.source === targets[0].id ? edge.target : edge.source)
      const result = newNodeFocusViewport(byId, targets, area.rect, getViewport(), related, showAll, { chatExpanded: area.chatExpanded })
      if (result.overflow && !showAll) notify(targetIds, batches, true)
      if (!result.viewport) return
      clearDisplayed()
      if (showAll) {
        displayedBatches = batches
        display.remember(targets)
      }
      moveTo(result.viewport, display.retryDisplayed)
    }

    // 聊天操作仍保护异步选区，但不取消镜头；画布操作保留原打断和手动查看入口。
    const interact = (event: Event) => {
      markCanvasInteraction()
      if (isChatInteraction(event)) return
      // 首帧之前可能还没启动可见性监听，收起面板的按下事件不能误判为打断。
      if (event.type !== 'pointercancel' && ((pendingShowAll && ids.size) || display.hasReadyMedia)) {
        if (stopWaiting || document.hidden || !canvasScreenRect(root.getBoundingClientRect())) return
      }
      if (ids.size) notify(queue.pendingTargets([...ids]), [...pendingBatches], pendingShowAll || ids.size > 1)
      cancel()
    }
    // 画布按下后本次拖入等松手再执行，聊天按下不占用画布手势。
    const startInteraction = (event: Event) => {
      if (!isChatInteraction(event)) pointerDown = true
      interact(event)
    }
    // 初始适配由 UI 订阅唤醒，后台标签由可见性监听唤醒，不循环请求动画帧。
    const scheduleFocus = () => {
      if (!ids.size || pointerDown || frame || stopWaiting || timer !== undefined || useUIStore.getState().pendingInitialView) return
      if (pendingShowAll && document.hidden) { waitForView(); return }
      if (pendingShowAll) frame = requestAnimationFrame(() => focus())
      else timer = setTimeout(() => focus(), 100)
    }
    // 指针释放后延续本次明确新增，拖动中不移动视口。
    const endInteraction = () => {
      pointerDown = false
      scheduleFocus()
    }
    // 聊天区触控滚动的取消事件不影响画布，画布取消手势则不重启等待中的聚焦。
    const cancelInteraction = (event: Event) => {
      if (isChatInteraction(event)) return
      pointerDown = false
      if (stopWaiting) cancel()
      else interact(event)
    }

    // 一对一替换继承预览检查和已展示身份，仅首次视口写入失败的占位需在替换时补聚焦。
    const receive = (event: Event) => {
      const request = (event as CustomEvent<CanvasNodeFocusRequest>).detail
      const ui = useUIStore.getState()
      if (request.projectId !== ui.currentProject?.id || request.flowId !== ui.currentFlow.id) return
      const prepared = queue.prepare(request)
      if (!prepared) return
      const { batch, fresh, replacingQueued, retryFocus } = prepared
      if (request.deferred) {
        if (batch) consumedBatches.add(batch)
        notify(new Set(request.ids), batch ? [batch] : [], request.ids.length > 1)
        return
      }
      // 批次只决定跨帧追加范围，同一帧的任务、上传和普通新增合并。手动定位仍独立处理。
      if (!replacingQueued && ids.size && pendingShowAll !== Boolean(request.showAll)) cancel()
      if (request.showAll || retryFocus) pendingShowAll = true
      if (batch) pendingBatches.add(batch)
      fresh.forEach(id => ids.add(id))
      scheduleFocus()
    }
    const unsubscribeNodes = queue.subscribeRemovals()
    // 切图、只读和重置初始视图取消旧请求；结束初始适配时只唤醒本画布实时新增。
    const unsubscribe = useUIStore.subscribe((state, previous) => {
      const switched = state.currentFlow.id !== previous.currentFlow.id || state.currentProject?.id !== previous.currentProject?.id
      if (switched) queue.reset()
      if (switched || state.viewOnly !== previous.viewOnly || (state.pendingInitialView && !previous.pendingInitialView)) cancel()
      else if (previous.pendingInitialView && !state.pendingInitialView) scheduleFocus()
    })
    root.addEventListener(CANVAS_MEDIA_READY_EVENT, mediaReady)
    window.addEventListener(CANVAS_NODE_FOCUS_EVENT, receive)
    document.addEventListener('pointerdown', startInteraction, true)
    window.addEventListener('pointerup', endInteraction)
    window.addEventListener('pointercancel', cancelInteraction)
    document.addEventListener('wheel', interact, true)
    document.addEventListener('keydown', interact, true)
    return () => {
      cancel()
      unsubscribeNodes()
      unsubscribe()
      root.removeEventListener(CANVAS_MEDIA_READY_EVENT, mediaReady)
      window.removeEventListener(CANVAS_NODE_FOCUS_EVENT, receive)
      document.removeEventListener('pointerdown', startInteraction, true)
      window.removeEventListener('pointerup', endInteraction)
      window.removeEventListener('pointercancel', cancelInteraction)
      document.removeEventListener('wheel', interact, true)
      document.removeEventListener('keydown', interact, true)
    }
  }, [getViewport, setViewport, getInternalNode, rootRef])
}
