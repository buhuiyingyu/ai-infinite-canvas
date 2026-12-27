import React from 'react'
import { MiniMap, Panel } from '@xyflow/react'
import { IconPlus, IconUpload } from '@tabler/icons-react'
import { ActionBar, ActionBarButton, ActionBarSeparator } from '@/components/ui/action-bar'
import CanvasViewportToolbar from './CanvasViewportToolbar'
import CanvasSelectionConnectHandle from './CanvasSelectionConnectHandle'
import type { SelectionLayout } from '../utils/groupFrame'
import { useUIStore } from '@/stores/uiStore'
import './canvasToolbar.less'

type Props = {
  selectionLayout: SelectionLayout | null
  viewOnly: boolean
  onUpload: () => void
  miniMapProps: React.ComponentProps<typeof MiniMap>
  onOrganize: () => void
  organizeDisabled?: boolean
}

// 装配画布操作、视图工具和选区连线入口；组内多选也可连线，不依赖打组权限。
export default function CanvasToolbar({ viewOnly, selectionLayout, onUpload, miniMapProps, onOrganize, organizeDisabled }: Props) {
  const activePanel = useUIStore((state) => state.activePanel)
  const setActivePanel = useUIStore((state) => state.setActivePanel)
  const [mapOpen, setMapOpen] = React.useState(false)
  const barRef = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => {
    const bar = barRef.current
    if (!bar) return
    const root = document.documentElement
    // 将主操作条高度交给新增面板，避免浮层遮挡按钮。
    const measure = () => root.style.setProperty('--canvas-action-bar-height', `${bar.getBoundingClientRect().height}px`)
    const observer = new ResizeObserver(measure)
    observer.observe(bar)
    measure()
    return () => { observer.disconnect(); root.style.removeProperty('--canvas-action-bar-height') }
  }, [])
  return (
    <>
    {!viewOnly && selectionLayout && <CanvasSelectionConnectHandle layout={selectionLayout} />}
    <Panel position="bottom-left" className="canvas-toolbar-position w-max max-w-[calc(100%_-_24px)]" data-ux-floating>
      <ActionBar ref={barRef} aria-label="画布操作" className="h-[46px] flex-nowrap gap-2 rounded-[14px] bg-white px-1.5 text-slate-600" onKeyDown={(event) => { if (event.key === 'Escape') { setMapOpen(false); setActivePanel(null) } }}>
        {/* 32px 热区中的 14px 图标右侧有 9px 留白，抵消后与竖线右侧的按钮间距一致。 */}
        <ActionBarButton label="上传素材" className="size-8 -mr-[9px] bg-transparent hover:bg-transparent aria-expanded:bg-transparent [&_svg]:size-3.5" disabled={viewOnly} onClick={onUpload}><IconUpload /></ActionBarButton>
        <ActionBarSeparator />
        <ActionBarButton label="添加节点" iconOnly={false} variant="default" className="h-8 gap-1 rounded-lg bg-violet-500 px-3 text-[13px] font-semibold text-white shadow-sm hover:bg-violet-600 aria-expanded:bg-violet-600 aria-expanded:text-white" aria-expanded={activePanel === 'add'} disabled={viewOnly} onClick={() => { setMapOpen(false); setActivePanel(activePanel === 'add' ? null : 'add') }}><IconPlus aria-hidden className="size-3.5" />添加</ActionBarButton>
      </ActionBar>
    </Panel>
    <CanvasViewportToolbar viewOnly={viewOnly} miniMapProps={miniMapProps} onOrganize={onOrganize} organizeDisabled={organizeDisabled} mapOpen={mapOpen} onMapOpenChange={setMapOpen} />
    </>
  )
}
