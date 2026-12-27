// 展示画布边缘与中心校准线，统一使用固定屏幕线宽的虚线。
import { useStore } from '@xyflow/react'
import type { CanvasGuides } from '../canvasAlignmentGuides'

// 将六类对齐坐标映射到屏幕，合并同方向的重合线，缩放时保持 1px 线宽。
export function CanvasAlignmentGuides({ guides }: { guides: CanvasGuides }) {
  const [tx, ty, zoom] = useStore(state => state.transform)
  const vertical = [...new Set([guides.vx, guides.cx, guides.rx].filter(value => value !== undefined))]
  const horizontal = [...new Set([guides.hy, guides.cy, guides.by].filter(value => value !== undefined))]
  return (
    <>
      {vertical.map(x => (
        <div key={`v-${x}`} aria-hidden="true" className="pointer-events-none absolute top-0 w-0 h-full border-l border-dashed border-[#A79ADC]" style={{ left: x * zoom + tx }} />
      ))}
      {horizontal.map(y => (
        <div key={`h-${y}`} aria-hidden="true" className="pointer-events-none absolute left-0 w-full h-0 border-t border-dashed border-[#A79ADC]" style={{ top: y * zoom + ty }} />
      ))}
    </>
  )
}
