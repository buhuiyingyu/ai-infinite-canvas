// 协调节点内部纵向滚动与画布平移、缩放，避免无溢出内容占用滚轮。
import type { WheelEvent } from 'react'

// 在捕获阶段仅拦截滚动容器仍可消费的纵向滚轮；编辑器可显式传入内层 DOM，未挂载时放行。
// 默认检查事件容器，保留原生滚动，到边界或缩放时交给画布。
export function handleNodeWheelCapture(event: WheelEvent<HTMLElement>, content: HTMLElement | null = event.currentTarget) {
  if (!content || event.ctrlKey || event.metaKey || Math.abs(event.deltaY) < 1) return
  const maxScrollTop = content.scrollHeight - content.clientHeight
  if (maxScrollTop <= 1) return
  // 与文本节点一致保留 1px 容差，避免小数像素使边界处仍持续拦截。
  if (event.deltaY < 0 ? content.scrollTop > 1 : content.scrollTop < maxScrollTop - 1) event.stopPropagation()
}
