// 提供画布右下角分层排列的小地图与缩放操作，提供一键整理与只读切换。
import type React from 'react'
import { MiniMap, Panel, useReactFlow, useStore } from '@xyflow/react'
import { IconPlus, IconMinus, IconMaximize, IconMap, IconLock, IconLockOpen, IconLayoutGrid } from '@tabler/icons-react'
import { ActionBar, ActionBarButton } from '@/components/ui/action-bar'
import { Button } from '@/components/AppButton'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useUIStore } from '@/stores/uiStore'

type Props = {
  viewOnly: boolean
  miniMapProps: React.ComponentProps<typeof MiniMap>
  onOrganize: () => void
  organizeDisabled?: boolean
  mapOpen: boolean
  onMapOpenChange: (open: boolean) => void
}

// 将视图操作固定在画布右下角；小地图开关由父组件保留，以维持新增面板的关闭联动。
export default function CanvasViewportToolbar({ viewOnly, miniMapProps, mapOpen, onMapOpenChange, onOrganize, organizeDisabled }: Props) {
  const flow = useReactFlow()
  const zoom = useStore((state) => state.transform[2])
  const minZoom = useStore((state) => state.minZoom)
  const maxZoom = useStore((state) => state.maxZoom)
  const setActivePanel = useUIStore((state) => state.setActivePanel)

  // 只切换本地编辑能力；视角和已提交任务保持原状。
  const toggleReadOnly = () => {
    useUIStore.getState().setViewOnly(!viewOnly)
  }

  return (
    <Panel position="bottom-right" className="canvas-viewport-toolbar-position w-max max-w-[calc(100%_-_24px)]" data-ux-floating>
      <ActionBar aria-label="画布视图操作" className="flex-col flex-nowrap items-end gap-2 rounded-none border-0 bg-transparent p-0 text-slate-400 shadow-none" onKeyDown={(event) => { if (event.key === 'Escape') { onMapOpenChange(false); setActivePanel(null) } }}>
        <Popover open={mapOpen} onOpenChange={onMapOpenChange}>
          <PopoverTrigger render={<ActionBarButton label="显示小地图" variant="outline" className="size-8 rounded-lg bg-white shadow-sm" aria-expanded={mapOpen} aria-controls="canvas-minimap-popover" />}><IconMap aria-hidden className="size-3.5" /></PopoverTrigger>
          {mapOpen && (
            <PopoverContent id="canvas-minimap-popover" side="top" sideOffset={8} align="end" className="canvas-toolbar-map w-[168px] gap-0 rounded-xl border border-border bg-white p-1.5 shadow-sm ring-0" aria-label="画布小地图">
              <div className="flex h-6 items-center justify-between text-slate-400">
                <span className="pl-0.5 text-[10px] font-semibold tracking-widest">MINIMAP</span>
                <Button variant="ghost" size="icon-xs" className="size-6" aria-label="收起小地图" title="收起小地图" onClick={() => onMapOpenChange(false)}><IconMinus aria-hidden className="size-3" /></Button>
              </div>
              {/* 配色只作用于导航缩略图；保留父级点击和平移回调，不改画布数据。 */}
              <MiniMap {...miniMapProps} maskColor="#efe9ff" maskStrokeColor="#ff4d94" maskStrokeWidth={1}
                style={{ ...miniMapProps.style, width: 154, height: 96 }} />
            </PopoverContent>
          )}
        </Popover>
        <div className="flex items-center gap-1">
          <ActionBarButton label="一键整理" className="size-7" disabled={viewOnly || organizeDisabled} onClick={onOrganize}><IconLayoutGrid aria-hidden className="size-3.5" /></ActionBarButton>
          <ActionBarButton label="自适应画布" className="size-7" onClick={() => void flow.fitView({ padding: 0.2, duration: 200 })}><IconMaximize aria-hidden className="size-3.5" /></ActionBarButton>
          <ActionBarButton label={viewOnly ? "恢复编辑" : "切换为只读"} aria-pressed={viewOnly} className="size-7 aria-pressed:bg-transparent aria-pressed:text-inherit" onClick={toggleReadOnly}>
            {viewOnly ? <IconLock aria-hidden className="size-3.5" /> : <IconLockOpen aria-hidden className="size-3.5" />}
          </ActionBarButton>
          <ActionBarButton label="缩小" className="size-7" disabled={zoom <= minZoom} onClick={() => void flow.zoomOut({ duration: 160 })}><IconMinus aria-hidden className="size-3.5" /></ActionBarButton>
          <span className="canvas-toolbar-zoom min-w-10 text-center text-xs font-semibold tabular-nums" aria-label={`缩放 ${Math.round(zoom * 100)}%`}>{Math.round(zoom * 100)}%</span>
          <ActionBarButton label="放大" className="size-7" disabled={zoom >= maxZoom} onClick={() => void flow.zoomIn({ duration: 160 })}><IconPlus aria-hidden className="size-3.5" /></ActionBarButton>
        </div>
      </ActionBar>
    </Panel>
  )
}
