// 管理图片编辑器中的骨架和深度蒙版画布，按各自的挂载条件绘制并回收待执行帧。
import React from 'react'
import { POSE_CANVAS_SIZE } from '../function/image-edit-canvas'

export type PosePoint = { name: string; x: number; y: number }
type PointerPhase = 'down' | 'move' | 'up'
type CanvasPointerHandler = (event: React.MouseEvent<HTMLCanvasElement>, phase: PointerPhase) => void

// 两块画布都按当前外框左上角取鼠标偏移，关节点的边界限制只在拖动时应用。
function canvasPoint(canvas: HTMLCanvasElement, event: React.MouseEvent<HTMLCanvasElement>) {
  const rect = canvas.getBoundingClientRect()
  return { x: event.clientX - rect.left, y: event.clientY - rect.top }
}

// 松开和移出画布都结束本次操作，保留原来的鼠标事件与传播方式。
function canvasMouseEvents(handle: CanvasPointerHandler) {
  return {
    onMouseDown: (event: React.MouseEvent<HTMLCanvasElement>) => handle(event, 'down'),
    onMouseMove: (event: React.MouseEvent<HTMLCanvasElement>) => handle(event, 'move'),
    onMouseUp: (event: React.MouseEvent<HTMLCanvasElement>) => handle(event, 'up'),
    onMouseLeave: (event: React.MouseEvent<HTMLCanvasElement>) => handle(event, 'up'),
  }
}

// 按画布中心创建独立的默认骨架，首次打开和手动重置使用同一组关节位置。
export const createDefaultPosePoints = (): PosePoint[] => {
  const w = POSE_CANVAS_SIZE.width
  const h = POSE_CANVAS_SIZE.height
  const cx = w / 2
  const cy = h / 2
  return [
    { name: 'head', x: cx, y: cy - 110 },
    { name: 'neck', x: cx, y: cy - 80 },
    { name: 'shoulderL', x: cx - 40, y: cy - 70 },
    { name: 'elbowL', x: cx - 70, y: cy - 20 },
    { name: 'wristL', x: cx - 60, y: cy + 40 },
    { name: 'shoulderR', x: cx + 40, y: cy - 70 },
    { name: 'elbowR', x: cx + 70, y: cy - 20 },
    { name: 'wristR', x: cx + 60, y: cy + 40 },
    { name: 'hipL', x: cx - 25, y: cy - 10 },
    { name: 'kneeL', x: cx - 30, y: cy + 70 },
    { name: 'ankleL', x: cx - 25, y: cy + 130 },
    { name: 'hipR', x: cx + 25, y: cy - 10 },
    { name: 'kneeR', x: cx + 30, y: cy + 70 },
    { name: 'ankleR', x: cx + 25, y: cy + 130 },
  ]
}

const POSE_LINES: [string, string][] = [
  ['head', 'neck'],
  ['neck', 'shoulderL'],
  ['shoulderL', 'elbowL'],
  ['elbowL', 'wristL'],
  ['neck', 'shoulderR'],
  ['shoulderR', 'elbowR'],
  ['elbowR', 'wristR'],
  ['neck', 'hipL'],
  ['neck', 'hipR'],
  ['hipL', 'kneeL'],
  ['kneeL', 'ankleL'],
  ['hipR', 'kneeR'],
  ['kneeR', 'ankleR'],
  ['hipL', 'hipR'],
]

// 关节点在模式切换时保留，只有弹窗打开且显示姿势时才调度重绘。
export function usePoseCanvas(active: boolean) {
  const [points, setPoints] = React.useState<PosePoint[]>(() => createDefaultPosePoints())
  const [draggingIndex, setDraggingIndex] = React.useState<number | null>(null)
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null)

  // 使用新数组恢复默认姿势，触发同一帧绘制流程。
  const resetPose = React.useCallback(() => setPoints(createDefaultPosePoints()), [])

  // 关节点更新后重画整张姿势图，保持骨架线在控制点下方。
  const drawPoseCanvas = React.useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, POSE_CANVAS_SIZE.width, POSE_CANVAS_SIZE.height)
    ctx.fillStyle = 'rgba(245,248,255,0.95)'
    ctx.fillRect(0, 0, POSE_CANVAS_SIZE.width, POSE_CANVAS_SIZE.height)

    ctx.strokeStyle = '#4953f8'
    ctx.lineWidth = 4
    ctx.lineCap = 'round'
    POSE_LINES.forEach(([a, b]) => {
      const pa = points.find((p) => p.name === a)
      const pb = points.find((p) => p.name === b)
      if (!pa || !pb) return
      ctx.beginPath()
      ctx.moveTo(pa.x, pa.y)
      ctx.lineTo(pb.x, pb.y)
      ctx.stroke()
    })

    points.forEach((p) => {
      ctx.beginPath()
      ctx.fillStyle = '#0f172a'
      ctx.strokeStyle = '#4953f8'
      ctx.lineWidth = 2
      ctx.arc(p.x, p.y, 8, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    })
  }, [points])

  React.useEffect(() => {
    if (!active) return
    // 弹窗过渡可能延后挂载画布。打开、切回姿势和移动关节点共用一次调度。
    let attempts = 0
    // 最多等待 60 帧，切换模式、关闭或更新关节点时取消上一帧。
    let frame = requestAnimationFrame(function paint() {
      if (!canvasRef.current) {
        attempts += 1
        if (attempts >= 60) return
        frame = requestAnimationFrame(paint)
        return
      }
      drawPoseCanvas()
    })
    return () => cancelAnimationFrame(frame)
  }, [drawPoseCanvas, active])

  // 按下时命中最近范围内的首个关节，仅移动被选中的点。
  const handlePointer = React.useCallback(
    (evt: React.MouseEvent<HTMLCanvasElement>, phase: PointerPhase) => {
      const canvas = canvasRef.current
      if (!canvas) return
      const { x, y } = canvasPoint(canvas, evt)

      if (phase === 'down') {
        const hitIndex = points.findIndex((p) => Math.hypot(p.x - x, p.y - y) <= 12)
        if (hitIndex >= 0) {
          setDraggingIndex(hitIndex)
        }
        return
      }

      if (phase === 'move') {
        if (draggingIndex === null) return
        setPoints((prev) =>
          prev.map((p, idx) =>
            idx === draggingIndex
              ? {
                  ...p,
                  x: Math.max(0, Math.min(POSE_CANVAS_SIZE.width, x)),
                  y: Math.max(0, Math.min(POSE_CANVAS_SIZE.height, y)),
                }
              : p,
          ),
        )
        return
      }

      setDraggingIndex(null)
    },
    [draggingIndex, points],
  )

  return { canvasRef, resetPose, draggingIndex, mouseEvents: canvasMouseEvents(handlePointer) }
}

// 圈选笔迹保存在当前画布中，脏标记供原保存逻辑判断是否生成局部引导图。
export function useDepthMask(open: boolean, maskEnabled: boolean) {
  const [maskDrawing, setMaskDrawing] = React.useState(false)
  const [maskDirty, setMaskDirty] = React.useState(false)
  const maskCanvasRef = React.useRef<HTMLCanvasElement | null>(null)
  const maskCtxRef = React.useRef<CanvasRenderingContext2D | null>(null)
  const maskDrawingRef = React.useRef(false)

  // 弹窗打开和参数同步只重置界面标记，不改写当前画布。
  const resetMaskFlags = React.useCallback(() => {
    setMaskDrawing(false)
    setMaskDirty(false)
  }, [])

  // 初始化画笔并结束旧笔划，保留原图层的笔触、透明度与合成方式。
  const initMaskCanvas = React.useCallback(() => {
    const canvas = maskCanvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, POSE_CANVAS_SIZE.width, POSE_CANVAS_SIZE.height)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = '#ff7a1a'
    ctx.lineWidth = 18
    ctx.globalAlpha = 0.92
    ctx.globalCompositeOperation = 'source-over'
    ctx.shadowBlur = 0
    maskCtxRef.current = ctx
    maskDrawingRef.current = false
  }, [])

  // 退出深度模式或清除圈选时，同时释放拖动状态。
  const resetMaskState = React.useCallback(() => {
    maskDrawingRef.current = false
    resetMaskFlags()
  }, [resetMaskFlags])

  React.useEffect(() => {
    if (!open) return
    if (!maskEnabled) return
    let frame: number | null = null
    // 弹窗过渡期间可能还未挂载蒙版，切换模式或关闭时取消等待。
    const ensureCanvas = () => {
      if (maskCanvasRef.current) {
        initMaskCanvas()
        return
      }
      frame = requestAnimationFrame(ensureCanvas)
    }
    ensureCanvas()
    return () => {
      if (frame !== null) cancelAnimationFrame(frame)
    }
  }, [initMaskCanvas, maskEnabled, open])

  React.useEffect(() => {
    if (!open) return
    if (maskEnabled) return
    maskCtxRef.current = null
    resetMaskState()
  }, [maskEnabled, open, resetMaskState])

  // 用同步标志衔接连续鼠标事件，避免依赖 React 提交后的光标状态。
  const handleMaskPointer = React.useCallback(
    (evt: React.MouseEvent<HTMLCanvasElement>, phase: PointerPhase) => {
      if (!maskEnabled) return
      const canvas = maskCanvasRef.current
      const ctx = maskCtxRef.current
      if (!canvas || !ctx) return
      const { x, y } = canvasPoint(canvas, evt)

      if (phase === 'down') {
        setMaskDrawing(true)
        maskDrawingRef.current = true
        setMaskDirty(true)
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.stroke()
        return
      }

      if (phase === 'move') {
        if (!maskDrawingRef.current) return
        ctx.lineTo(x, y)
        ctx.stroke()
        return
      }

      setMaskDrawing(false)
      maskDrawingRef.current = false
    },
    [maskEnabled],
  )

  // 清除当前画布后重新初始化画笔，允许直接开始下一次圈选。
  const clearMask = React.useCallback(() => {
    if (maskCtxRef.current) {
      maskCtxRef.current.clearRect(0, 0, POSE_CANVAS_SIZE.width, POSE_CANVAS_SIZE.height)
      initMaskCanvas()
    }
    resetMaskState()
  }, [initMaskCanvas, resetMaskState])

  return { maskCanvasRef, maskDrawing, maskDirty, resetMaskFlags, clearMask, mouseEvents: canvasMouseEvents(handleMaskPointer) }
}
