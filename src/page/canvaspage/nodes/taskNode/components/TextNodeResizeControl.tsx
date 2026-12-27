// 提供文本节点右下角的拖动与键盘缩放入口。
import { NodeResizeControl } from '@xyflow/react'
import { TEXT_NODE_LIMITS } from '../../../nodeSizes'
import { resizeTextNodeByArrow, saveTextNodeResize } from '../../function/text-edit'

// 仅响应方向键，阻止同一按键继续触发画布移动。
export function TextNodeResizeControl({ id, nodeWidth, nodeHeight }: { id: string; nodeWidth: number; nodeHeight: number }) {
  return (
    <NodeResizeControl
      className="nodrag nopan"
      position="bottom-right"
      onResizeEnd={saveTextNodeResize}
      {...TEXT_NODE_LIMITS}
      style={{ width: 24, height: 24, background: 'transparent', border: 0, zIndex: 10 }}
    >
      <button
        type="button"
        className="absolute inset-0 cursor-nwse-resize rounded-sm border-0 bg-transparent p-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
        aria-label="调整文本节点大小"
        title="拖拽或使用方向键调整文本节点大小"
        onKeyDown={(event) => {
          if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return
          event.preventDefault()
          event.stopPropagation()
          resizeTextNodeByArrow(id, event.key, nodeWidth, nodeHeight)
        }}
      >
        <span className="pointer-events-none absolute bottom-1 right-1 size-2.5 border-b-2 border-r-2 border-primary" />
      </button>
    </NodeResizeControl>
  )
}
