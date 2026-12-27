// 为已有连线路径叠加淡紫到紫色的流光与宽光晕，不参与命中或节点数据保存。
import type { CSSProperties } from 'react'

// 细分叠色沿路径长度渐进加深，避免只分两三段产生明显色阶；不依赖屏幕方向或 DOM 测量。
const GRADIENT_STEPS = Array.from({ length: 15 }, (_, index) => ({
  offset: (index + 1) * 10 / 16,
  opacity: 1 / (15 - index),
}))

// 将路径归一化为三个等距周期，以清晰圆头亮芯、柔化紫色渐变和淡光晕同步流动。
export function EdgeFlowHighlight({ path }: { path: string }) {
  return (
    <g className="canvas-edge-flow" aria-hidden="true" pointerEvents="none" fill="none" stroke="#c4b5fd" strokeWidth={3} strokeLinecap="round">
      <path d={path} pathLength={96} strokeWidth={9} opacity={0.1} style={{ strokeDasharray: '10 22' }} />
      <path d={path} pathLength={96} style={{ strokeDasharray: '10 22' }} />
      {/* 只柔化叠色层，避免扩大已有外圈光晕或把底芯和圆头一起模糊。 */}
      <g className="canvas-edge-flow__gradient">
        {GRADIENT_STEPS.map(({ offset, opacity }) => (
          <path key={offset} d={path} pathLength={96} stroke="#8b5cf6" opacity={opacity}
            style={{ strokeDasharray: `${10 - offset} ${22 + offset}`, '--edge-flow-phase': `${-offset}px` } as CSSProperties} />
        ))}
      </g>
    </g>
  )
}
