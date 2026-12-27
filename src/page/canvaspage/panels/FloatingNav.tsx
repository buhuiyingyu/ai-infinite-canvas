// 画布顶部导航；应用内离开通过路由器等待聊天中断。
import { useNavigate } from 'react-router'
import React from 'react'
import { IconHome, IconFolder } from '@tabler/icons-react'
import { cn } from 'cn'
import { ActionBar, ActionBarButton } from '@/components/ui/action-bar'
import { useUIStore } from '@/stores/uiStore'
import { useMenu } from '@/app/menu/MenuProvider'
import { getMenuPath } from '@/app/menu/menu'
import CanvasEntityMenu from './CanvasEntityMenu'
import ProjectIdentityCell from '@/page/projectpage/components/ProjectIdentityCell'
import './canvasPanels.less'

// 将画布导航分置左右两侧，依靠两条 ActionBar 自带的 pointer-events-auto 保留操作，让中间空白区的事件落到画布。
export default function FloatingNav({ className, projectName, projectId, onRenameProject }: { className?: string; projectName: string; projectId?: string | null; onRenameProject: (nextName: string) => Promise<void> }) {
  const navigate = useNavigate()
  const [entityOpen, setEntityOpen] = React.useState(false)
  const { paths } = useMenu()
  const activePanel = useUIStore((state) => state.activePanel)
  const setActivePanel = useUIStore((state) => state.setActivePanel)
  const setPanelAnchorY = useUIStore((state) => state.setPanelAnchorY)
  const updateAnchor = (element: HTMLButtonElement) => {
    const rect = element.getBoundingClientRect()
    setPanelAnchorY(rect.top + rect.height / 2)
  }
  // Entity 浮层锚定自身按钮；宽度不足时由定位组件限制在视口内。
  return (
    <div data-ux-floating className={cn('floating-nav pointer-events-none fixed inset-x-4 top-2 z-20 flex items-start justify-between gap-2 max-sm:inset-x-2', className)}>
      {/* 首页图标在 28px 按钮内居中，整组左移 7px 后可见图标与创作档案保持相同边距。 */}
      <ActionBar aria-label="画布导航" className="-ml-[7px] min-w-0 flex-nowrap justify-start border-0 bg-transparent p-0 text-foreground shadow-none" onKeyDown={(event) => { if (event.key === 'Escape') setActivePanel(null) }}>
        {paths.has(getMenuPath('/')) && <ActionBarButton label="返回首页" aria-label="首页" className="size-7 hover:bg-gray-200" onClick={() => navigate('/')}><IconHome aria-hidden className="size-3.5" /></ActionBarButton>}
        <ProjectIdentityCell key={projectId || ''} projectName={projectName} canEdit={Boolean(projectId)} onRename={onRenameProject} />
        <CanvasEntityMenu open={entityOpen}
          onOpenChange={(open) => { setEntityOpen(open); if (open) setActivePanel(null) }} />
      </ActionBar>
      <ActionBar aria-label="创作档案操作" className="shrink-0 border-0 bg-transparent p-0 shadow-none" onKeyDown={(event) => { if (event.key === 'Escape') setActivePanel(null) }}>
          {/* 创作档案自行管理开关；先关闭 Entity 浮层，避免面板重叠。 */}
          <ActionBarButton label="创作档案" iconOnly={false} variant="outline" className="h-8 gap-1.5 rounded-lg bg-white px-3 text-[13px] font-normal text-slate-600 shadow-none hover:border-slate-300 hover:bg-white hover:text-foreground" aria-controls="canvas-archive-panel" aria-expanded={activePanel === 'gallery'} onMouseEnter={(event) => updateAnchor(event.currentTarget)} onClick={(event) => {
            updateAnchor(event.currentTarget)
            setEntityOpen(false)
            setActivePanel(activePanel === 'gallery' ? null : 'gallery')
          }}><IconFolder aria-hidden className="size-3.5" />创作档案</ActionBarButton>
      </ActionBar>
    </div>
  )
}
