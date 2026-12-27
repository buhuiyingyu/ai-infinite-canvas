// 首页装饰区域的指针、键盘与尺寸订阅；位置仅在当前组件挂载期间保留。
import { useLayoutEffect, useRef } from 'react'
import { clampDecorationPosition, getDecorationFraction, getDecorationLimits, resolveDecorationPosition, type DecorationBounds, type DecorationLimits, type DecorationPoint } from './homeDecorationGeometry'

type DecorationItem = { element: HTMLButtonElement; originalStyle: string | null; position: DecorationPoint | null; fraction: DecorationPoint | null; limits: DecorationLimits | null }
type ActiveDrag = { item: DecorationItem; pointerId: number; offset: DecorationPoint; start: DecorationPoint }

// 默认以所属侧翼的完整内容区域作为边界。
function getAreaBounds(area: HTMLElement): DecorationBounds {
  const rect = area.getBoundingClientRect()
  return { left: 0, top: 0, right: rect.width, bottom: rect.height }
}

// 为一个独立区域管理位置与叠放；自定义边界使用相对区域左上角的 CSS 像素坐标。
export function useHomeDecorationDrag(getBounds: (area: HTMLElement) => DecorationBounds = getAreaBounds) {
  const areaRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const mountedArea = areaRef.current
    if (!mountedArea) return
    const area = mountedArea
    const items: DecorationItem[] = Array.from(area.querySelectorAll<HTMLButtonElement>('[data-home-decoration]'), element => ({ element, originalStyle: element.getAttribute('style'), position: null, fraction: null, limits: null }))
    const byElement = new Map(items.map(item => [item.element, item]))
    let active: ActiveDrag | null = null
    let topZ = 1
    let frame = 0
    let disposed = false

    // 只更新装饰节点的位置，不触发首页会话或卡片列表重渲染。
    function place(item: DecorationItem, point: DecorationPoint) {
      if (!item.limits) return
      item.position = clampDecorationPosition(point, item.limits)
      item.fraction = getDecorationFraction(item.position, item.limits, item.fraction ?? undefined)
      Object.assign(item.element.style, { left: `${item.position.x}px`, top: `${item.position.y}px`, right: 'auto', translate: 'none' })
    }

    // 先清理活动状态再释放捕获，避免 lostpointercapture 重入；取消时回到本次拖动起点。
    function finish(cancel = false) {
      const drag = active
      if (!drag) return
      active = null
      if (cancel) place(drag.item, drag.start)
      delete drag.item.element.dataset.decorationHeld
      if (drag.item.element.hasPointerCapture(drag.pointerId)) drag.item.element.releasePointerCapture(drag.pointerId)
    }

    // 初次沿用 CSS 默认位置；后续按比例重排。隐藏时保留比例，重新出现时恢复到合法范围。
    function layout() {
      if (disposed) return
      const areaRect = area.getBoundingClientRect()
      const bounds = getBounds(area)
      for (const item of items) {
        const element = item.element
        if (!element.getClientRects().length || !areaRect.width || !areaRect.height) {
          if (active?.item === item) finish()
          item.limits = null
          continue
        }
        const rect = element.getBoundingClientRect()
        const style = getComputedStyle(element)
        const limits = getDecorationLimits(bounds, rect.width, rect.height, parseFloat(style.getPropertyValue('--decoration-angle')) || 0, parseFloat(style.getPropertyValue('--decoration-max-scale')) || 1, parseFloat(style.getPropertyValue('--decoration-hover-lift')) || 0)
        // 不让尺寸已无法容纳的交互项溢出；容器恢复后再显示。
        element.style.visibility = limits ? '' : 'hidden'
        if (active?.item === item && JSON.stringify(limits) !== JSON.stringify(item.limits)) finish()
        item.limits = limits
        if (!limits) continue
        place(item, item.fraction ? resolveDecorationPosition(item.fraction, limits) : { x: rect.left - areaRect.left, y: rect.top - areaRect.top })
      }
    }

    // 合并同一帧的容器及内容尺寸通知，避免读取、写入布局交错。
    function scheduleLayout() {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(layout)
    }

    // 仅接受主指针左键；捕获后即使移出模块或区域，仍能完成当前拖动。
    function onPointerDown(event: PointerEvent) {
      if (!event.isPrimary || event.button !== 0 || active) return
      const item = byElement.get(event.currentTarget as HTMLButtonElement)
      if (!item?.limits || !item.position) return
      // 保留按钮原生鼠标聚焦；文本选择和触屏滚动由局部 CSS 禁用，原生拖放另行阻止。
      const rect = item.element.getBoundingClientRect()
      item.element.setPointerCapture(event.pointerId)
      item.element.style.zIndex = String(++topZ)
      item.element.dataset.decorationHeld = ''
      active = { item, pointerId: event.pointerId, offset: { x: event.clientX - rect.left, y: event.clientY - rect.top }, start: { ...item.position } }
    }

    // 使用实时区域坐标计算位移，页面滚动后也保持抓取点与指针对齐。
    function onPointerMove(event: PointerEvent) {
      if (!active || active.pointerId !== event.pointerId) return
      if (event.pointerType === 'mouse' && event.buttons === 0) { finish(); return }
      const rect = area.getBoundingClientRect()
      place(active.item, { x: event.clientX - rect.left - active.offset.x, y: event.clientY - rect.top - active.offset.y })
    }

    // 正常松手或捕获丢失时保留位置；系统取消指针时撤销本次移动。
    function onPointerEnd(event: PointerEvent) {
      if (active?.pointerId === event.pointerId && active.item.element === event.currentTarget) finish(event.type === 'pointercancel')
    }

    // 聚焦后用方向键移动，Shift 加大步长；移动同样限位并提升当前项层级。
    function onKeyDown(event: KeyboardEvent) {
      const delta: Record<string, DecorationPoint> = { ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 }, ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 } }
      const direction = delta[event.key]
      const item = byElement.get(event.currentTarget as HTMLButtonElement)
      if (!direction || !item?.position || !item.limits || active) return
      event.preventDefault()
      event.stopPropagation()
      const step = event.shiftKey ? 24 : 8
      item.element.style.zIndex = String(++topZ)
      place(item, { x: item.position.x + direction.x * step, y: item.position.y + direction.y * step })
    }

    // Escape 只取消当前装饰拖动，不拦截页面其他快捷键。
    function onEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || !active) return
      event.preventDefault()
      event.stopPropagation()
      finish(true)
    }

    // 窗口失焦或切到后台时结束抓取，防止返回页面后继续粘着鼠标。
    function onBlur() { finish() }
    // 仅在页面隐藏时结束拖动，正常可见性恢复不改变已停放的位置。
    function onVisibilityChange() { if (document.hidden) finish() }
    // 阻止装饰触发浏览器原生拖放，避免进入输入框的文件上传流程。
    function onDragStart(event: DragEvent) { event.preventDefault() }

    const observer = new ResizeObserver(scheduleLayout)
    observer.observe(area)
    for (const { element } of items) {
      observer.observe(element)
      element.addEventListener('pointerdown', onPointerDown)
      element.addEventListener('pointermove', onPointerMove)
      element.addEventListener('pointerup', onPointerEnd)
      element.addEventListener('pointercancel', onPointerEnd)
      element.addEventListener('lostpointercapture', onPointerEnd)
      element.addEventListener('keydown', onKeyDown)
      element.addEventListener('dragstart', onDragStart)
    }
    window.addEventListener('keydown', onEscape, true)
    window.addEventListener('blur', onBlur)
    document.addEventListener('visibilitychange', onVisibilityChange)
    layout()
    return () => {
      disposed = true
      finish()
      cancelAnimationFrame(frame)
      observer.disconnect()
      window.removeEventListener('keydown', onEscape, true)
      window.removeEventListener('blur', onBlur)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      for (const { element, originalStyle } of items) {
        element.removeEventListener('pointerdown', onPointerDown)
        element.removeEventListener('pointermove', onPointerMove)
        element.removeEventListener('pointerup', onPointerEnd)
        element.removeEventListener('pointercancel', onPointerEnd)
        element.removeEventListener('lostpointercapture', onPointerEnd)
        element.removeEventListener('keydown', onKeyDown)
        element.removeEventListener('dragstart', onDragStart)
        if (originalStyle === null) element.removeAttribute('style')
        else element.setAttribute('style', originalStyle)
      }
    }
  }, [getBounds])

  return areaRef
}
