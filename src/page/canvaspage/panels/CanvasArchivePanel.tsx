// 承载画布右上角创作档案浮层，复用档案勾选、删除及添加到当前画布入口。
import { IconX } from '@tabler/icons-react'
import { Button } from '@/components/AppButton'
import { PanelCard } from '@/components/PanelCard'
import { stopPanelWheelPropagation } from '@/components/panelWheel'
import ArchiveGallery from '@/page/components/assets/ArchiveGallery'
import { useUIStore } from '@/stores/uiStore'
import { convertAndAddCanvasResources } from '../import/canvasResourceNodes'

// 画布浮层负责显示和关闭，共用操作条仅将所选素材添加到当前画布。
export default function CanvasArchivePanel() {
  const active = useUIStore((state) => state.activePanel)
  const setActivePanel = useUIStore((state) => state.setActivePanel)

  // 关闭浮层后将焦点还给导航入口，避免键盘操作落到已卸载的关闭按钮上。
  const handleClose = () => {
    setActivePanel(null)
    document.querySelector<HTMLButtonElement>('[aria-controls="canvas-archive-panel"]')?.focus()
  }

  if (active !== 'gallery') return null
  return <div id="canvas-archive-panel" className="asset-center-panel-root canvas-side-assets fixed" data-ux-floating
    role="dialog" aria-labelledby="canvas-archive-title" onWheel={stopPanelWheelPropagation}
    onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation(); handleClose() } }}>
    <PanelCard className="gap-0 rounded-lg border-0 bg-popover p-0 py-0 text-popover-foreground ring-0 shadow-[0_12px_32px_rgba(30,40,60,0.08),0_2px_8px_rgba(30,40,60,0.05)]">
      <div className="asset-center-panel-stack flex flex-col overflow-hidden">
        <div className="asset-center-panel-header flex items-center justify-between gap-2 px-4 pt-3">
          <h2 id="canvas-archive-title" className="font-medium">创作档案</h2>
          <Button aria-label="关闭创作档案" variant="ghost" size="icon-sm" onClick={handleClose}><IconX aria-hidden /></Button>
        </div>
        <ArchiveGallery mode="canvas" onAddToCanvas={async (assetIds) => { await convertAndAddCanvasResources({ assetIds }) }} />
      </div>
    </PanelCard>
  </div>
}
