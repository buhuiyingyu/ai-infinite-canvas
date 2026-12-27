// 绘制普通节点和多选选框共用的连线加号，指针命中由各自外层控制。
import { IconPlus } from '@tabler/icons-react'

// 节点端口随视口缩放，需要抵消父级变换；选区按钮已经使用屏幕坐标。
export function CanvasHandlePlus({ zoom, screenSpace = false }: { zoom: number; screenSpace?: boolean }) {
  const scale = screenSpace ? 1 : zoom
  // 10%～50% 缩放时外观从 18px 平滑过渡到 26px，不改变外层的 26px 命中框。
  const size = (18 + 8 * Math.min(1, Math.max(0, (zoom - 0.1) / 0.4))) / scale
  return (
    <span className="pointer-events-none grid place-items-center rounded-full" aria-hidden
      style={{ width: size, height: size, background: '#fff', color: '#667085',
        boxShadow: `0 ${2 / scale}px ${8 / scale}px rgba(15,23,42,0.16)` }}>
      <IconPlus size={14 * size / 26} stroke={1.8} />
    </span>
  )
}
