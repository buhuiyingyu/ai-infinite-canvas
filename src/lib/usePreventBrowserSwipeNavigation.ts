import { useEffect } from 'react'
import type React from 'react'
import { isTextInputElement } from './isTextInputElement'

type Options = {
  enabled?: boolean
  rootRef: React.RefObject<HTMLElement | null>
  withinSelector: string
}

// 在画布和子流程区域阻止触控板横向滑动触发浏览器前进或后退。
export function usePreventBrowserSwipeNavigation({
  enabled = true,
  rootRef,
  withinSelector,
}: Options): void {
  useEffect(() => {
    if (!enabled) return
    const root = rootRef.current
    if (!root) return

    // 指针或焦点在输入区时保留原生滚动，其他区域只拦截以横向为主的手势。
    const onWheelCapture = (e: WheelEvent) => {
      const target = e.target as HTMLElement | null
      if (!target) return
      if (isTextInputElement(target) || isTextInputElement(document.activeElement)) return
      if (!target.closest(withinSelector)) return

      const dx = Math.abs(e.deltaX)
      const dy = Math.abs(e.deltaY)
      const isHorizontal = dx > 0 && dx >= dy
      if (isHorizontal) e.preventDefault()
    }

    root.addEventListener('wheel', onWheelCapture, { capture: true, passive: false })
    return () => {
      root.removeEventListener('wheel', onWheelCapture, true)
    }
  }, [enabled, rootRef, withinSelector])
}

