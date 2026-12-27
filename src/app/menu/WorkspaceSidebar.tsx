// 组合工作区品牌、产品浮层、主导航与底部用户信息，并保存桌面侧栏宽度偏好。
import React from 'react'
import { IconChevronLeft, IconChevronRight } from '@tabler/icons-react'
import { Button } from '@/components/AppButton'
import { Hint } from '@/components/ui/hint'
import { useMenu } from './MenuProvider'
import WorkspaceBrand from './WorkspaceBrand'
import WorkspaceNavigation from './WorkspaceNavigation'
import WorkspaceUserMenu from './WorkspaceUserMenu'
import ProductSwitcher from './ProductSwitcher'

const SIDEBAR_COLLAPSED_KEY = 'workspace_sidebar_collapsed'

// 读取浏览器中的侧栏偏好；没有记录或无法访问存储时默认展开。
function readSidebarCollapsed(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1'
  } catch {
    return false
  }
}

// 以 234px／66px 桌面侧栏组合品牌、产品入口、导航和账号栏，收起状态保存在本地。
export default function WorkspaceSidebar() {
  const menu = useMenu()
  const [collapsed, setCollapsed] = React.useState(readSidebarCollapsed)

  // 点击时立即保存，刷新页面后也能恢复刚才的选择。
  const toggleCollapsed = () => {
    const next = !collapsed
    setCollapsed(next)
    try {
      window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? '1' : '0')
    } catch {
      // 存储不可用时仍允许当前页面切换。
    }
  }

  const toggleButton = <Button type="button" variant="ghost" size="icon" className="hidden lg:absolute lg:-right-5 lg:top-2 lg:z-10 lg:inline-flex lg:size-10 lg:rounded-full lg:border-0 lg:bg-transparent lg:p-1 lg:hover:bg-transparent" aria-label={collapsed ? '展开侧边栏' : '收起侧边栏'} onClick={toggleCollapsed}>
    <span className="flex size-5.5 items-center justify-center rounded-full border border-[#e4e8ee] bg-white text-[#9aa3b2] shadow-[0_2px_6px_rgba(31,34,48,0.1)] transition-[color,background,box-shadow] duration-150 group-hover/button:bg-[#f7f9fc] group-hover/button:text-[#1a1d23] group-hover/button:shadow-[0_3px_9px_rgba(31,34,48,0.16)]">
      {collapsed ? <IconChevronRight className="size-[13px]" aria-hidden /> : <IconChevronLeft className="size-[13px]" aria-hidden />}
    </span>
  </Button>

  return <aside data-collapsed={collapsed} className={`peer group/sidebar border-b border-[#e4e8ee] bg-background p-4 lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:flex-col lg:border-r lg:border-b-0 lg:pt-[13px] lg:pb-3.5 lg:data-[collapsed=true]:[--sidebar-link-padding:0px] ${collapsed ? 'lg:w-[66px] lg:px-2' : 'lg:w-[234px] lg:px-3.5'}`}>
    <div className="relative flex shrink-0 items-center justify-start gap-[7px] lg:group-data-[collapsed=true]/sidebar:flex-col">
      <WorkspaceBrand to={menu.landingPath ?? '/'} collapsed={collapsed} />
      <ProductSwitcher />
    </div>
    {collapsed ? <Hint content="展开侧边栏" side="right" className="pointer-events-none">{toggleButton}</Hint> : toggleButton}
    <WorkspaceNavigation items={menu.items} collapsed={collapsed} />
    <WorkspaceUserMenu />
  </aside>
}
