// 为工作区页面提供常驻侧栏与唯一的主内容区。
import { Outlet } from 'react-router'
import WorkspaceSidebar from './menu/WorkspaceSidebar'

// 主内容及浮动控件同步避让 234px 展开侧栏和 66px 收起侧栏。
export default function WorkspaceLayout() {
  return <div className="workspace-home min-h-dvh bg-background text-foreground font-sans">
    <WorkspaceSidebar />
    <main className="workspace-home__main px-6 pb-6 lg:ml-[234px] lg:[--workspace-sidebar-width:234px] lg:peer-data-[collapsed=true]:ml-[66px] lg:peer-data-[collapsed=true]:[--workspace-sidebar-width:66px] lg:px-10 lg:pb-10">
      <Outlet />
    </main>
  </div>
}
