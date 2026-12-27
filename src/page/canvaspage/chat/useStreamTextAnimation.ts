// 让助手正文和公开思考共用浏览器渐显时间轴、减少动态效果设置与收尾清理。
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { fadeDuration, finishStreamText, getStreamGlyphs, type StreamPart } from './streamTextAnimation'

// 使用文档时间轴对齐每个字的起点，重排或 Markdown 结构变化后仍接续原进度。
function animateGlyph(element: HTMLElement) {
  const animation = element.animate([{ opacity: 0 }, { opacity: 1 }], {
    duration: fadeDuration,
    // 横坐标线性时，该贝塞尔曲线对应预览的 3t² − 2t³。
    easing: 'cubic-bezier(0.333333, 0, 0.666667, 1)',
    fill: 'backwards',
  })
  animation.startTime = Number(element.dataset.streamOnset)
  return animation
}

// 仅暴露仍需播放的文字范围，隐藏、断线和取消时让已到达的内容立即显全。
export function useStreamTextAnimation(part: StreamPart | undefined, enabled: boolean) {
  const ref = useRef<HTMLDivElement>(null)
  const glyphs = part && getStreamGlyphs(part)
  const [settled, setSettled] = useState(0)
  const end = glyphs?.length ? glyphs[glyphs.length - 1].onset + fadeDuration : 0
  const active = useMemo(() => {
    if (!enabled || end <= settled || end <= performance.now() || typeof Element === 'undefined'
      || !Element.prototype.animate || !window.matchMedia || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    return glyphs
  }, [enabled, end, settled, glyphs])

  useLayoutEffect(() => {
    if (!part) return
    if (!active || !ref.current) {
      finishStreamText(part)
      return
    }
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const animations = Array.from(ref.current.querySelectorAll<HTMLElement>('[data-stream-onset]'), animateGlyph)
    // 浏览器逐帧绘制，React 只在最后一次渐显结束或用户关闭动效时回收临时标记。
    const finish = () => setSettled(end)
    const timer = window.setTimeout(finish, Math.max(0, end - performance.now()))
    motion.addEventListener('change', finish)
    return () => {
      window.clearTimeout(timer)
      motion.removeEventListener('change', finish)
      animations.forEach(animation => animation.cancel())
    }
  }, [active, end, part])

  return { ref, glyphs: active }
}
