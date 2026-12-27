// 管理画布视角、网格高亮、小地图定位及浏览器手势隔离。
import { useCallback, useEffect, useRef, type RefObject, type ComponentProps } from 'react'
import { useReactFlow, useStore, type MiniMap, type Node as FlowNode } from '@xyflow/react'
import { useNewNodeFocus } from './useNewNodeFocus'
import { useRFStore } from '@/stores/canvasStore'
import { useUIStore } from '@/stores/uiStore'
import { usePreventBrowserSwipeNavigation } from '@/lib/usePreventBrowserSwipeNavigation'
import { getNodeAbsRect } from './utils/nodeBounds'
import { resourceManager } from '@/lib/resources'

type CanvasFocusWindow = Window & {
  __tcFocusNode?: (nodeId: string) => void
}

type CanvasMiniMapProps = ComponentProps<typeof MiniMap>
type CanvasMiniMapClick = NonNullable<CanvasMiniMapProps['onClick']>
type CanvasMiniMapNodeClick = NonNullable<CanvasMiniMapProps['onNodeClick']>

// 外部定位和小地图点击均先单选，再从最新图换算实际外框。仅小地图允许使用点击时的节点兜底。
function selectCanvasNodeRect(id: string, fallback?: FlowNode) {
  useRFStore.setState(state => ({
    nodes: state.nodes.map(node => {
      const selected = node.id === id
      return node.selected === selected ? node : { ...node, selected }
    }),
  }))
  const byId = new Map(useRFStore.getState().nodes.map(node => [node.id, node]))
  const target = byId.get(id) ?? fallback
  return target && getNodeAbsRect(target, byId)
}

// 整个画布共用根引用和节点定位逻辑，保留各入口的手势与缩放策略。
export function useCanvasViewport(rootRef: RefObject<HTMLDivElement | null>, nodeCount: number) {
  const rf = useReactFlow()
  const pendingInitialView = useUIStore(s => s.pendingInitialView)
  const setPendingInitialView = useUIStore(s => s.setPendingInitialView)
  const viewportMoving = useStore((state) => state.paneDragging)
  useNewNodeFocus(rootRef)
  const spotlightFrameRef = useRef<number | null>(null)
  const spotlightClientPointRef = useRef<{ x: number; y: number } | null>(null)
  const lastMeasuredCanvasWidthRef = useRef<number | null>(null)
  const viewInitializedRef = useRef(false)
  const lastPointerScreenRef = useRef<{ x: number; y: number } | null>(null)
  usePreventBrowserSwipeNavigation({ rootRef, withinSelector: '.tc-canvas__flow' })

  // 平移时隐藏鼠标附近的深色网格。
  const setSpotlightVisible = useCallback((visible: boolean) => {
    const root = rootRef.current
    if (!root) return
    root.style.setProperty('--tc-spotlight-opacity', visible ? '1' : '0')
  }, [])

  // 将最后一次指针位置转换为画布内的高亮中心。
  const flushSpotlightPosition = useCallback(() => {
    spotlightFrameRef.current = null
    const root = rootRef.current
    const point = spotlightClientPointRef.current
    if (!root || !point) return
    const rect = root.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    const localX = Math.max(0, Math.min(rect.width, point.x - rect.left))
    const localY = Math.max(0, Math.min(rect.height, point.y - rect.top))
    root.style.setProperty('--tc-spotlight-x', `${Math.round(localX)}px`)
    root.style.setProperty('--tc-spotlight-y', `${Math.round(localY)}px`)
  }, [])

  // 同一帧只更新一次网格高亮。
  const queueSpotlightPosition = useCallback((clientX: number, clientY: number) => {
    spotlightClientPointRef.current = { x: clientX, y: clientY }
    if (spotlightFrameRef.current !== null) return
    spotlightFrameRef.current = window.requestAnimationFrame(flushSpotlightPosition)
  }, [flushSpotlightPosition])

  useEffect(() => () => {
    if (spotlightFrameRef.current !== null) {
      window.cancelAnimationFrame(spotlightFrameRef.current)
    }
  }, [])

  useEffect(() => {
    if (typeof document === 'undefined') return
    const root = document.documentElement
    if (viewportMoving) {
      root.setAttribute('data-canvas-viewport-moving', 'true')
      setSpotlightVisible(false)
      resourceManager.setViewportMoving(true)
    } else {
      root.removeAttribute('data-canvas-viewport-moving')
      resourceManager.setViewportMoving(false)
    }
    return () => {
      root.removeAttribute('data-canvas-viewport-moving')
      resourceManager.setViewportMoving(false)
    }
  }, [setSpotlightVisible, viewportMoving])

  useEffect(() => {
    const root = rootRef.current
    if (!root || typeof ResizeObserver === 'undefined') return

    // 可用宽度改变时平移半个差值，保持画面中心稳定。
    const syncViewportWithWidth = (width: number) => {
      if (!Number.isFinite(width) || width <= 0) return
      const nextWidth = Math.round(width)
      const prevWidth = lastMeasuredCanvasWidthRef.current
      lastMeasuredCanvasWidthRef.current = nextWidth
      if (prevWidth === null || prevWidth === nextWidth) return

      const viewport = rf.getViewport?.()
      const zoom = viewport?.zoom
      if (!viewport || !Number.isFinite(zoom) || zoom <= 0) return

      const deltaWidth = nextWidth - prevWidth
      const nextViewport = {
        x: viewport.x + deltaWidth / 2,
        y: viewport.y,
        zoom,
      }
      rf.setViewport?.(nextViewport, { duration: 0 })
    }

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (!entry) return
      syncViewportWithWidth(entry.contentRect.width)
    })

    observer.observe(root)
    return () => {
      observer.disconnect()
    }
  }, [rf])

  useEffect(() => {
    const focusWindow = window as CanvasFocusWindow
    // 外部定位至少拉近至 80%，空尺寸仍按一个画布单位取中心。
    focusWindow.__tcFocusNode = (nodeId: string) => {
      try {
        if (!nodeId) return
        const rect = selectCanvasNodeRect(nodeId)
        if (!rect) return
        const x = rect.x + Math.max(1, rect.w) / 2
        const y = rect.y + Math.max(1, rect.h) / 2
        rf.setCenter?.(x, y, { zoom: Math.max(rf.getViewport?.().zoom ?? 1, 0.8), duration: 250 })
      } catch {
        // 画布卸载期间不阻断外部调用。
      }
    }
    return () => {
      try {
        if (focusWindow.__tcFocusNode) delete focusWindow.__tcFocusNode
      } catch {
        // 画布卸载期间不阻断外部调用。
      }
    }
  }, [rf])

  useEffect(() => {
    if (!pendingInitialView) return
    // 空图加载完成后即消费初始视角请求，避免首个新建节点触发过期的 fitView。
    if (!nodeCount) {
      setPendingInitialView(null)
      return
    }
    viewInitializedRef.current = false
    // 服务端图不决定浏览器视角；进入画布后仅按当前节点自适应显示。
    rf.fitView?.({ padding: 0.2 })
    setPendingInitialView(null)
    viewInitializedRef.current = true
  }, [pendingInitialView, nodeCount, rf, setPendingInitialView])

  // 小地图按实际外框居中，保留当前倍率和点击时的节点快照。
  const focusNodeFromMiniMap = useCallback((node: FlowNode) => {
    const rect = selectCanvasNodeRect(node.id, node)
    if (!rect) return
    const currentZoom = rf.getViewport?.().zoom ?? 1
    rf.setCenter?.(rect.x + rect.w / 2, rect.y + rect.h / 2, { zoom: currentZoom, duration: 260 })
  }, [rf])

  // 小地图点击空白时仅平移视口。
  const handleMiniMapClick = useCallback<CanvasMiniMapClick>((event, position) => {
    event.preventDefault()
    event.stopPropagation()
    const currentZoom = rf.getViewport?.().zoom ?? 1
    rf.setCenter?.(position.x, position.y, { zoom: currentZoom, duration: 180 })
  }, [rf])

  // 阻止小地图节点点击同时触发底图定位。
  const handleMiniMapNodeClick = useCallback<CanvasMiniMapNodeClick>((event, node) => {
    event.preventDefault()
    event.stopPropagation()
    focusNodeFromMiniMap(node as FlowNode)
  }, [focusNodeFromMiniMap])

  useEffect(() => {
    const root = rootRef.current
    if (!root) return

    // 避免浏览器页面缩放与画布缩放叠加。
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return
      event.preventDefault()
      event.stopPropagation()
    }
    root.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      root.removeEventListener('wheel', onWheel)
    }
  }, [])

  useEffect(() => {
    // 仅拦截发生在当前画布内部的浏览器手势。
    const shouldBlockGesture = (target: EventTarget | null) => {
      if (!(target instanceof Node)) return false
      const root = rootRef.current
      return Boolean(root && root.contains(target))
    }
    // 画布自行处理缩放，不改变页面比例。
    const blockGesture = (event: Event) => {
      if (!shouldBlockGesture(event.target)) return
      event.preventDefault()
    }
    window.addEventListener('gesturestart', blockGesture, { passive: false } as AddEventListenerOptions)
    window.addEventListener('gesturechange', blockGesture, { passive: false } as AddEventListenerOptions)
    window.addEventListener('gestureend', blockGesture, { passive: false } as AddEventListenerOptions)
    return () => {
      window.removeEventListener('gesturestart', blockGesture as EventListener)
      window.removeEventListener('gesturechange', blockGesture as EventListener)
      window.removeEventListener('gestureend', blockGesture as EventListener)
    }
  }, [])

  return { viewportMoving, lastPointerScreenRef, queueSpotlightPosition, setSpotlightVisible, handleMiniMapClick, handleMiniMapNodeClick }
}
