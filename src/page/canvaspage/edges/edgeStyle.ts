// 分别维护已建立连线的基础样式和各拖线入口共用的预览样式。
import type { CSSProperties } from 'react'

const lineWidth = 2

export const edgeStyle: CSSProperties = {
  stroke: 'rgba(15,23,42,0.82)',
  strokeWidth: lineWidth,
  opacity: 1,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
}

// 多选吸附和子流程使用实线，单节点拖线和未吸附的多选拖线使用虚线。
export const solidConnectionStyle = {
  stroke: '#7b5bff',
  strokeWidth: lineWidth,
  strokeLinecap: 'round',
} satisfies CSSProperties

export const dashedConnectionStyle = {
  ...solidConnectionStyle,
  strokeDasharray: '4 5',
}
