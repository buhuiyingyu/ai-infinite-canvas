import { toast } from '@/components/toast'
import type { FrameSample } from '@/page/canvaspage/nodes/taskNode/types'
import {
  MAX_FRAME_ANALYSIS_SAMPLES
} from '@/page/canvaspage/nodes/taskNodeHelpers'
import { captureFramesAtTimes } from '@/lib/videoFrameExtractor'
import React from 'react'
import type { CanvasResult } from '../../canvasContent'
import type { NodeActionModule } from './types'

export const videoFramesAction: NodeActionModule = {
  execute(context) {
    if (!context.commands?.videoFrames) throw new Error('当前节点不支持抽帧预览')
    return context.commands.videoFrames()
  },
}

// 抽帧结果随节点保留，重新抽取或节点卸载时由同一清理入口回收临时地址。
export function useVideoFrameSamples(result?: CanvasResult) {
  const frameSampleUrlsRef = React.useRef<string[]>([])
  const [frameSamples, setFrameSamples] = React.useState<FrameSample[]>([])
  const [, setFrameCaptureLoading] = React.useState(false)

  const cleanupFrameSamples = useCleanupFrameSamples({ frameSampleUrlsRef, setFrameSamples })

  React.useEffect(() => cleanupFrameSamples, [cleanupFrameSamples])
  const handleCaptureVideoFrames = useCaptureVideoFrames({
    result, setFrameCaptureLoading,
    cleanupFrameSamples, frameSampleUrlsRef, setFrameSamples,
  })
  return { frameSamples, cleanupFrameSamples, handleCaptureVideoFrames }
}

export type UseCleanupFrameSamplesOptions = {
  frameSampleUrlsRef: React.RefObject<string[]>
  setFrameSamples: React.Dispatch<React.SetStateAction<FrameSample[]>>
}

// 释放本地抽帧 URL 并清空预览；空列表复用原引用，避免 StrictMode 清理重放触发节点重渲染。
export function useCleanupFrameSamples(options: UseCleanupFrameSamplesOptions) {
  const { frameSampleUrlsRef, setFrameSamples } = options
  return React.useCallback(() => {
    frameSampleUrlsRef.current.forEach((u) => {
      try {
        URL.revokeObjectURL(u)
      } catch {
        // ignore
      }
    })
    frameSampleUrlsRef.current = []
    setFrameSamples(samples => samples.length ? [] : samples)
  }, [])
}

export type UseCaptureVideoFramesOptions = {
  result?: CanvasResult
  setFrameCaptureLoading: React.Dispatch<React.SetStateAction<boolean>>
  cleanupFrameSamples: () => void
  frameSampleUrlsRef: React.RefObject<string[]>
  setFrameSamples: React.Dispatch<React.SetStateAction<FrameSample[]>>
}

// 按当前视频的播放地址和毫秒时长抽帧，换算为秒后沿用采样规则；本地帧只保留在预览区。
export function useCaptureVideoFrames(options: UseCaptureVideoFramesOptions) {
  const { result, setFrameCaptureLoading, cleanupFrameSamples, frameSampleUrlsRef, setFrameSamples } = options
  return React.useCallback(async () => {
    const src = result?.http_url
    if (!src) {
      toast('当前没有可用的视频链接', 'error')
      return
    }
    const duration = result?.duration_milliseconds
    const sampleTimes = (() => {
      if (typeof duration === 'number' && Number.isFinite(duration) && duration > 0) {
        const durationSeconds = Math.max(1, duration / 1000)
        const floorSeconds = Math.floor(durationSeconds)
        const times: number[] = []
        const step = floorSeconds + 1 > MAX_FRAME_ANALYSIS_SAMPLES
          ? Math.ceil((floorSeconds + 1) / MAX_FRAME_ANALYSIS_SAMPLES)
          : 1
        for (let t = 0;t <= floorSeconds;t += step) {
          times.push(Number(t.toFixed(2)))
        }
        if (!times.includes(Number(durationSeconds.toFixed(2)))) {
          times.push(Number(durationSeconds.toFixed(2)))
        }
        return times
      }
      return [1]
    })().filter((t, idx, arr) => Number.isFinite(t) && t >= 0 && arr.indexOf(t) === idx)

    setFrameCaptureLoading(true)
    cleanupFrameSamples()
    try {
      const { frames } = await captureFramesAtTimes({ type: 'url', url: src }, sampleTimes)
      frameSampleUrlsRef.current = frames.map((f) => f.objectUrl)
      setFrameSamples(
        frames.map((f) => ({
          url: f.objectUrl,
          time: f.time,
          blob: f.blob,
          remoteUrl: null,
          description: null,
          describing: false,
        })),
      )
      if (!frames.length) {
        toast('未能抽取到有效帧，可能受跨域或视频格式限制', 'error')
      } else {
        toast(`已抽取 ${frames.length} 帧`, 'success')
      }
    } catch (err: any) {
      console.error('captureFramesAtTimes error', err)
      const message =
        (err?.message as string | undefined) ||
        '抽帧失败，可能是跨域或视频格式不支持'
      toast(message, 'error')
    } finally {
      setFrameCaptureLoading(false)
    }
  }, [cleanupFrameSamples, result, frameSampleUrlsRef, setFrameSamples, setFrameCaptureLoading])
}
