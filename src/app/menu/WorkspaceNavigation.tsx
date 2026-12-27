// 按工作区菜单的目录与页面关系递归展示可折叠侧栏导航。
import * as React from 'react'
import { cn } from 'cn'
import { IconChevronRight } from '@tabler/icons-react'
import { buttonVariants } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Hint } from '@/components/ui/hint'
import { NavLink, useLocation } from 'react-router'
import type { WorkspaceMenuNode } from '@/api/workspaceMenu'
import { getLocalMenuPath } from './menu'
import './workspaceNavigation.less'

type VisibleMenuNode = {
  item: WorkspaceMenuNode
  children: VisibleMenuNode[]
  active: boolean
  key: string
}

type PageMenuNode = Extract<WorkspaceMenuNode, { type: 'page' }>

// 菜单复用按钮焦点反馈，但移除占位边框和按下位移，保证各状态图文位置一致。
const rowClass = 'w-full min-w-0 justify-start rounded-[10px] border-0 px-3 font-normal text-[#4a5160] transition-colors duration-[140ms] hover:text-[#1a1d23] active:not-aria-[haspopup]:translate-y-0 lg:group-data-[collapsed=true]/sidebar:justify-center lg:group-data-[collapsed=true]/sidebar:pe-0'

// 一次构建可见侧栏树与当前路径标记；隐藏父级遮住后代，但不改动授权树。
function buildVisibleMenu(items: WorkspaceMenuNode[], pathname: string): VisibleMenuNode[] {
  return items.flatMap((item, index): VisibleMenuNode[] => {
    if (item.type === 'page' && item.hidden_entry) return []
    const children = buildVisibleMenu(item.children, pathname)
    if (item.type === 'directory' && children.length === 0) return []
    const route = item.type === 'page' ? getLocalMenuPath(item.path) : null
    const selfActive = !!route && (route === '/' ? pathname === '/' : pathname === route || pathname.startsWith(`${route}/`))
    return [{
      item, children, active: selfActive || children.some(child => child.active),
      key: item.type === 'page' ? `${item.path}-${index}` : `${item.code}-${index}`,
    }]
  })
}

// 共用页面与分组的分层尺寸、原色图标和缩进；缺少图标时保留收起态的可见名称。
function menuRowAppearance(item: WorkspaceMenuNode, depth: number) {
  const localRoute = item.type === 'page' ? getLocalMenuPath(item.path) : null
  const home = localRoute === '/'
  // 子菜单按 36px／63px／90px 缩进，最多三级；桌面收起时清除缩进以保持图标居中。
  const indent = home ? 10 : depth === 0 ? 12 : 36 + (Math.min(depth, 3) - 1) * 27
  const style = { paddingInlineStart: `var(--sidebar-link-padding, ${indent}px)` }
  const appearance = cn(rowClass, depth === 0
    ? 'h-10 gap-3 text-sm hover:bg-[rgba(17,24,39,0.043)]'
    : 'h-auto gap-2.5 rounded-[9px] py-2 pr-2.5 text-[13px] hover:bg-[#f7f9fc]',
    'leading-[normal]', home && 'my-0.5 gap-2.5 px-2.5 hover:bg-transparent')
  // 图片直接展示接口资源原色，不随菜单文字或选中状态重新着色。
  const content = <>{item.icon && <img src={item.icon} alt="" aria-hidden className={cn('shrink-0 object-contain', home ? 'size-5' : depth === 0 ? 'size-[18px]' : 'size-4')} />}<span className={`truncate ${item.icon ? 'lg:group-data-[collapsed=true]/sidebar:sr-only' : ''}`}>{item.name}</span></>
  return { localRoute, style, content, appearance }
}

// 分组和有 children 的页面整行只控制展开；分层设置行高，展开本身不添加选中背景。
function MenuBranchRow({ node, collapsed, depth, pathname }: { node: VisibleMenuNode; collapsed: boolean; depth: number; pathname: string }) {
  const [open, setOpen] = React.useState(node.active)
  React.useEffect(() => {
    // 同一路由允许手动收起；路由变化进入该分组时再次打开。
    if (node.active) setOpen(true)
  }, [pathname, node.active])

  const { content, style, appearance } = menuRowAppearance(node.item, depth)
  const label = `${open ? '收起' : '展开'}${node.item.name}子菜单`
  // 折叠按钮不使用 ghost 的展开态灰底；仅在悬停时提示可点击。
  const trigger = <CollapsibleTrigger type="button" aria-label={label}
    className={cn(buttonVariants({ variant: null, size: null }), appearance, 'bg-transparent', open && 'text-[#1a1d23]')} style={style}>
    {content}<IconChevronRight className={`ml-auto size-3.5 text-[#9aa3b2] transition-transform duration-150 lg:group-data-[collapsed=true]/sidebar:hidden ${open ? 'rotate-90' : ''}`} aria-hidden />
  </CollapsibleTrigger>
  return <li className="min-w-0"><Collapsible open={open} onOpenChange={setOpen}>
    {collapsed ? <Hint content={label} side="right" className="pointer-events-none max-lg:hidden">{trigger}</Hint> : trigger}
    {/* 父级关闭时保留子级展开状态，面板负责隐藏不可操作的链接。 */}
    <CollapsibleContent keepMounted><MenuLinks nodes={node.children} collapsed={collapsed} depth={depth + 1} pathname={pathname} /></CollapsibleContent>
  </Collapsible></li>
}

// 叶子页面按路由显示首页渐变、一级灰底或子级紫底选中态，其他产品路径整页打开。
function MenuLeafRow({ item, collapsed, depth }: { item: PageMenuNode; collapsed: boolean; depth: number }) {
  const { localRoute, style, content, appearance } = menuRowAppearance(item, depth)
  const target = item.open_in_new_tab ? '_blank' : undefined
  const rel = target ? 'noopener noreferrer' : undefined
  const link = localRoute
    ? <NavLink to={localRoute} end={localRoute === '/'} aria-label={item.name} target={target} rel={rel}
        className={({ isActive }) => cn(buttonVariants({ variant: null, size: null }), appearance, localRoute === '/'
          ? cn('font-semibold hover:text-[#3b26c9]', isActive
            ? 'bg-[linear-gradient(90deg,#e5dbff,#dce4ff)] text-[#3b26c9] shadow-[inset_0_0_0_1px_rgba(123,91,255,0.45)] hover:bg-[linear-gradient(90deg,#e5dbff,#dce4ff)]'
            : 'bg-[linear-gradient(90deg,#f3eeff,#ecf0ff)] text-[#4a35d8] shadow-[inset_0_0_0_1px_rgba(123,91,255,0.2)] hover:bg-[linear-gradient(90deg,#ebe3ff,#e3e9ff)]')
          : isActive ? depth === 0
            ? 'bg-[rgba(17,24,39,0.067)] font-semibold text-[#1a1d23] hover:bg-[rgba(17,24,39,0.067)] hover:text-[#1a1d23]'
            : 'bg-[#efe9ff] font-semibold text-[#7b5bff] hover:bg-[#efe9ff] hover:text-[#7b5bff]'
          : 'bg-transparent')}
        style={style}>{content}</NavLink>
    : <a href={item.path} aria-label={item.name} target={target} rel={rel}
        className={cn(buttonVariants({ variant: null, size: null }), appearance, 'bg-transparent')}
        style={style}>{content}</a>
  return <li className="min-w-0">{collapsed ? <Hint content={item.name} side="right" className="pointer-events-none max-lg:hidden">{link}</Hint> : link}</li>
}

// 保留接口同级顺序与节点身份，以 2px 行间距排列菜单，子列表与父级之间同样留白。
function MenuLinks({ nodes, collapsed, depth = 0, pathname }: { nodes: VisibleMenuNode[]; collapsed: boolean; depth?: number; pathname: string }) {
  return <ul className={`grid gap-0.5 ${depth > 0 ? 'pt-0.5' : ''}`}>{nodes.map(node => node.item.type === 'page' && node.item.children.length === 0
    ? <MenuLeafRow key={node.key} item={node.item} collapsed={collapsed} depth={depth} />
    : <MenuBranchRow key={node.key} node={node} collapsed={collapsed} depth={depth} pathname={pathname} />)}</ul>
}

// 导航两侧对称预留滚动条空间；桌面展开时首个首页入口距顶部 87px，收起共用行尺寸。
export default function WorkspaceNavigation({ items, collapsed }: { items: WorkspaceMenuNode[]; collapsed: boolean }) {
  const { pathname } = useLocation()
  const nodes = React.useMemo(() => buildVisibleMenu(items, pathname), [items, pathname])
  return <nav className="workspace-navigation -mx-2 mt-6 pb-6 lg:mt-[42px] lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pb-20 lg:group-data-[collapsed=false]/sidebar:-mx-3.5 lg:group-data-[collapsed=false]/sidebar:px-0.5 lg:group-data-[collapsed=true]/sidebar:-mx-2" aria-label="主导航"><MenuLinks nodes={nodes} collapsed={collapsed} pathname={pathname} /></nav>
}
