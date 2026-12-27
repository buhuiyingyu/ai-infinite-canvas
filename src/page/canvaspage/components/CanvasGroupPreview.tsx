// 为普通、组内、跨组和组内外混合多选绘制统一选框并定位操作条。
import { useStore } from '@xyflow/react'
import { GroupNodeActionToolbar } from '../nodes/GroupNodeActionToolbar'
import { getNodeToolbarOffset } from '../nodes/nodeToolbarLayout'
import type { NodeRect } from '../utils/nodeBounds'

// 松手后绘制带组边距的选框，并定位对应选区槽位的操作条。
export function CanvasGroupPreview({ frame, slot, canGroup, showToolbar }: { frame: NodeRect; slot: 'nodes' | 'groups'; canGroup: boolean; showToolbar: boolean }) {
  const [tx, ty, zoom] = useStore(state => state.transform)
  const selecting = useStore(state => state.userSelectionActive)
  if (selecting) return null

  const left = frame.x * zoom + tx
  const top = frame.y * zoom + ty
  const toolbarBottom = top - getNodeToolbarOffset(zoom, 'group')
  return (
    <>
      {/* 与 React Flow 渲染层同级并排在其后，避免大选区的底色盖住更高一层的画布工具。 */}
      <div aria-hidden="true" className="tc-group-preview pointer-events-none absolute left-0 top-0 z-[4]"
        style={{ width: frame.w * zoom, height: frame.h * zoom, transform: `translate(${left}px, ${top}px)` }} />
      {/* 与单组操作条一样，底边锚定在选框上方，允许随选框移出视口。 */}
      {showToolbar && (
        <div onMouseDown={event => event.stopPropagation()} onClick={event => event.stopPropagation()}
          role="toolbar" aria-label="框选操作栏" className="absolute z-20 pointer-events-auto empty:hidden"
          style={{ left: left + frame.w * zoom / 2, top: toolbarBottom, transform: 'translate(-50%, -100%)' }}>
          <GroupNodeActionToolbar mode="selection" slot={slot} canGroup={canGroup} />
        </div>
      )}
    </>
  )
}
