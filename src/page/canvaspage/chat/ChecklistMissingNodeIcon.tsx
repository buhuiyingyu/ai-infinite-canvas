// 生成清单专用的断裂图片图标，表示原节点已无法在当前画布中找到。
import type { IconProps } from '@tabler/icons-react'

// 用断开的外框与中间裂纹区分节点缺失和带叉的媒体失败图标，沿用清单图标的尺寸、描边与颜色。
export function ChecklistMissingNodeIcon({ size = 21, stroke = 1.6, className, ...props }: IconProps) {
  return <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24"
    fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round"
    className={`icon icon-checklist-missing-node${className ? ` ${className}` : ''}`} {...props}>
    <path d="M10 3H6a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3h3M15 3h3a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3h-4" />
    <path d="m13 3-3 6 4 3-4 5 2 4M3 16l4-4 3 3m5 0 2-2 4 4" />
    <path d="M7 7h.01" />
  </svg>
}
