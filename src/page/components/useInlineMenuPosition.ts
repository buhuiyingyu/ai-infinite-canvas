// 管理 @ 与 / 菜单的字符锚点、视口避让及画布变换同步，保留各自高度规则。
import React from 'react'

export type InlineMenuTriggerRect = { left: number; top: number; bottom: number }

// Skill 默认固定 320px；素材菜单提供内容高度，保持原有随内容伸缩的展示。
export function useInlineMenuPosition(anchor: HTMLElement | null,
  getTriggerRect: () => InlineMenuTriggerRect | null, width: number, placement: 'top' | 'bottom', getContentHeight?: () => number) {
  const [position, setPosition] = React.useState<React.CSSProperties>({ visibility: 'hidden' })
  React.useLayoutEffect(() => {
    if (!anchor) return
    // 只改变浮层位置与可见高度，不改变选区或编辑器数据。
    const reposition = () => {
      const trigger = getTriggerRect()
      if (!trigger) return
      const bounds = anchor.getBoundingClientRect()
      const menuWidth = Math.min(width, window.innerWidth - 16)
      const above = Math.max(0, trigger.top - 14)
      const below = Math.max(0, window.innerHeight - trigger.bottom - 14)
      const targetHeight = Math.min(getContentHeight?.() ?? 320, 320, window.innerHeight * .45)
      const preferAbove = placement === 'top'
      const preferredSpace = preferAbove ? above : below
      const otherSpace = preferAbove ? below : above
      const useAbove = preferredSpace >= targetHeight || preferredSpace >= otherSpace ? preferAbove : !preferAbove
      const height = Math.min(targetHeight, useAbove ? above : below)
      const next: React.CSSProperties = {
        width: menuWidth,
        left: Math.max(8, Math.min(trigger.left, window.innerWidth - menuWidth - 8)),
        top: Math.max(8, Math.min(useAbove ? trigger.top - 6 - height : trigger.bottom + 6, window.innerHeight - height - 8)),
        height,
        // 触发符滚出输入框时隐藏浮层，滚回后恢复，避免菜单悬在已不可见的文字旁。
        visibility: trigger.bottom < bounds.top || trigger.top > bounds.bottom ? 'hidden' : 'visible',
      }
      setPosition(current => Object.keys(next).every(key => current[key as keyof React.CSSProperties] === next[key as keyof React.CSSProperties]) ? current : next)
    }
    reposition()
    const observer = new ResizeObserver(reposition)
    observer.observe(anchor)
    window.addEventListener('resize', reposition)
    window.addEventListener('scroll', reposition, true)
    // React Flow 的 transform 不产生 resize/scroll；逐帧只比对输入区矩形，变化后才测量字符。
    let previous = anchor.getBoundingClientRect()
    let frame = 0
    const trackTransform = () => {
      const rect = anchor.getBoundingClientRect()
      if (rect.left !== previous.left || rect.top !== previous.top || rect.width !== previous.width || rect.height !== previous.height) {
        previous = rect
        reposition()
      }
      frame = requestAnimationFrame(trackTransform)
    }
    frame = requestAnimationFrame(trackTransform)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      window.removeEventListener('resize', reposition)
      window.removeEventListener('scroll', reposition, true)
    }
  }, [anchor, getTriggerRect, width, placement, getContentHeight])
  return position
}
