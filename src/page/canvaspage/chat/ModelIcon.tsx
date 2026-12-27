// 模型选择器和生成清单共用的目录图标，尺寸和颜色由展示位置控制。
import { useState } from 'react'
import { IconCube } from '@tabler/icons-react'
import type { CanvasModel } from '@/api/canvasModels'

// 缺图或加载失败时显示通用方块。调用方按 URL 设置 key，避免旧地址的失败状态影响新图标。
export function ModelIcon({ src, className }: { src: CanvasModel['icon']; className: string }) {
  const [failed, setFailed] = useState(false)
  if (!src || failed) return <IconCube aria-hidden className={className} />
  return <img src={src} alt="" draggable={false} className={`${className} object-contain`} onError={() => setFailed(true)} />
}
