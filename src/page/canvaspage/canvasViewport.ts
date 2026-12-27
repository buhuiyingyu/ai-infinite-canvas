// 统一读取可操作画布区域与有效指针，屏幕遮挡和画布缩放只在这里换算。
import type { NodeRect, XY } from './utils/nodeBounds'

const panelSelector = '.tc-ai-chat--expanded, .canvas-side-assets, [data-canvas-occlusion]'

// 裁去贴边面板占用的区域，悬浮菜单不参与永久视口布局。
export function canvasScreenRect(host = typeof document === 'undefined' ? null : document.querySelector('.react-flow')?.getBoundingClientRect()): NodeRect | null {
  if (!host || host.width <= 0 || host.height <= 0) return null
  let rect = { x: host.left, y: host.top, w: host.width, h: host.height }
  for (const panel of document.querySelectorAll(panelSelector)) {
    const box = panel.getBoundingClientRect()
    if (!box.width || !box.height || box.right <= rect.x || box.left >= rect.x + rect.w || box.bottom <= rect.y || box.top >= rect.y + rect.h) continue
    if (box.height >= host.height / 2) {
      if (box.left <= host.left + 24) { const right = rect.x + rect.w; rect.x = Math.min(right, box.right); rect.w = right - rect.x }
      else if (box.right >= host.right - 24) rect.w = Math.max(0, box.left - rect.x)
    } else if (box.width >= host.width / 2) {
      if (box.top <= host.top + 24) { const bottom = rect.y + rect.h; rect.y = Math.min(bottom, box.bottom); rect.h = bottom - rect.y }
      else if (box.bottom >= host.bottom - 24) rect.h = Math.max(0, box.top - rect.y)
    }
  }
  return rect.w > 0 && rect.h > 0 ? rect : null
}

// 仅在新增目标被遮挡或页面处于后台时监听可见区域变化，由调用方在恢复、切图或卸载时停止监听。
export function waitForCanvasVisibility(root: HTMLElement, resume: () => void): () => void {
  // 后台只等标签页恢复，回到前台再由聚焦入口按最新面板判断可用区域。
  if (document.hidden) {
    document.addEventListener('visibilitychange', resume)
    return () => document.removeEventListener('visibilitychange', resume)
  }
  // 面板可能在画布外的 Portal 中卸载，画布本身的尺寸未必变化。
  const check = () => {
    if (!document.hidden && canvasScreenRect(root.getBoundingClientRect())) resume()
  }
  const resize = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(check)
  const panels = new MutationObserver(check)
  // 只观察面板、画布及其祖先，避免消息流和画布内部的每次更新都触发测量。
  for (const target of [root, ...document.querySelectorAll(panelSelector)]) {
    resize?.observe(target)
    for (let element: Element | null = target; element; element = element.parentElement) {
      panels.observe(element, { childList: true, attributeFilter: ['class', 'style', 'hidden', 'data-canvas-occlusion'] })
    }
  }
  document.addEventListener('visibilitychange', check)
  window.addEventListener('resize', check)
  return () => {
    resize?.disconnect()
    panels.disconnect()
    document.removeEventListener('visibilitychange', check)
    window.removeEventListener('resize', check)
  }
}

// 将可见屏幕区域转换到画布坐标；没有挂载画布时由调用方使用初始锚点。
export function canvasViewRect(): NodeRect | null {
  if (typeof document === 'undefined') return null
  const viewport = document.querySelector<HTMLElement>('.react-flow__viewport')
  const host = viewport?.closest('.react-flow') ?? viewport?.parentElement
  const bounds = host?.getBoundingClientRect()
  const rect = canvasScreenRect(bounds)
  if (!viewport || !bounds || !rect) return null
  const transform = getComputedStyle(viewport).transform || viewport.style.transform
  const matrix = transform.match(/^matrix(3d)?\((.+)\)$/)
  const values = matrix?.[2].split(',').map(Number)
  const zoom = values?.[0] || Number(transform.match(/scale\(([^)]+)\)/)?.[1]) || 1
  const translate = transform.match(/translate\(([-\d.]+)px,\s*([-\d.]+)px\)/)
  const tx = values?.[matrix?.[1] ? 12 : 4] ?? Number(translate?.[1] ?? 0)
  const ty = values?.[matrix?.[1] ? 13 : 5] ?? Number(translate?.[2] ?? 0)
  return { x: (rect.x - bounds.left - tx) / zoom, y: (rect.y - bounds.top - ty) / zoom, w: rect.w / zoom, h: rect.h / zoom }
}

// 全局入口始终使用可见中心，不让旧选区影响新建位置。
export function canvasCenter(size = { w: 420, h: 240 }): XY {
  const view = canvasViewRect()
  return view ? { x: view.x + (view.w - size.w) / 2, y: view.y + (view.h - size.h) / 2 } : { x: 80, y: 80 }
}

// 粘贴仅接受当前未遮挡画布内的指针；侧栏或窗口外的旧坐标回退到可见中心。
export function canvasPasteScreenPoint(pointer?: XY | null): XY {
  const rect = canvasScreenRect()
  if (rect && pointer && pointer.x >= rect.x && pointer.x <= rect.x + rect.w && pointer.y >= rect.y && pointer.y <= rect.y + rect.h) {
    const target = document.elementFromPoint?.(pointer.x, pointer.y)
    if (!target || (target.closest('.react-flow') && !target.closest('[data-ux-floating], input, textarea, [contenteditable="true"], [role="dialog"]'))) return pointer
  }
  return rect ? { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 } : { x: window.innerWidth / 2, y: window.innerHeight / 2 }
}
