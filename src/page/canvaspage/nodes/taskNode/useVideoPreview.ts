// 协调单个视频节点的首次悬停等待、缓存命中和控制栏淡出，不为闲置节点注册全局监听。
import { useCallback, useLayoutEffect, useRef, useState } from 'react'

export type VideoPreviewPhase = 'active' | 'leaving' | 'cached'

// 只在首次停留满 100ms 后申请播放器。切换结果时旧播放器和等待任务都不能沿用。
export function useVideoPreview(resultId: string | null | undefined, src: string | null | undefined) {
  const [preview, setPreview] = useState<{
    resultId: typeof resultId
    src: string
    phase: VideoPreviewPhase
  } | null>(null)
  // 渲染时先隔离旧状态，避免新地址沿用 active 状态抢先请求一次。
  if (preview && (preview.resultId !== resultId || preview.src !== src)) setPreview(null)
  const phase = preview?.phase
  const waiting = useRef<number | undefined>(undefined)
  const inside = useRef(false)

  // 快速划过不触发组件更新，后台标签页不启动新的媒体请求。
  const schedule = useCallback(() => {
    window.clearTimeout(waiting.current)
    if (!src || document.hidden) return
    waiting.current = window.setTimeout(() => {
      if (inside.current && !document.hidden) setPreview({ resultId, src, phase: 'active' })
    }, 100)
  }, [resultId, src])

  // 切换主结果时即使地址相同也要重建，避免把前一条视频的进度和音量带给新结果。
  useLayoutEffect(() => {
    if (inside.current) schedule()
    return () => window.clearTimeout(waiting.current)
  }, [schedule])

  useLayoutEffect(() => {
    if (phase !== 'leaving') return
    const timer = window.setTimeout(() => {
      setPreview(current => current?.phase === 'leaving' ? { ...current, phase: 'cached' } : current)
    }, 150)
    return () => window.clearTimeout(timer)
  }, [phase])

  // 缓存中的播放器仍保有原生媒体对象，淡出期间移回也直接激活。
  function enter() {
    inside.current = true
    if (preview && !document.hidden) setPreview({ ...preview, phase: 'active' })
    else schedule()
  }

  // 鼠标离开、画面离屏或标签页隐藏都结束本轮预览，重复通知不延长保留时间。
  const leave = useCallback(() => {
    inside.current = false
    window.clearTimeout(waiting.current)
    setPreview(current => current?.phase === 'active' ? { ...current, phase: 'leaving' } : current)
  }, [])

  // 缓存淘汰或播放资源失败后恢复到仅封面状态。
  const evict = useCallback(() => setPreview(null), [])
  return { phase, enter, leave, evict }
}
