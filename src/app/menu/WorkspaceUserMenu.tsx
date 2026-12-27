// 展示工作区侧栏底部的用户信息及账号操作菜单。
import { IconChartBar, IconDots, IconEdit, IconLogout } from '@tabler/icons-react'
import { useNavigate } from 'react-router'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useAuth } from '@/stores/authStore'
import { USAGE_PATH } from '../routes'
import { useMenu } from './MenuProvider'
import { getMenuPath } from './menu'

// 账号菜单默认采用灰蓝文字和浅色图标，悬停与键盘焦点使用同一套浅灰底、深色前景反馈。
const accountItemClass = 'h-9 gap-2 rounded-lg px-2.5 text-[13px] font-normal leading-5 text-slate-600 transition-colors hover:bg-[#f6f7f9] hover:text-slate-950 focus:bg-[#f6f7f9] focus:text-slate-950 [&_svg]:text-slate-400 hover:[&_svg]:text-slate-950 not-data-[variant=destructive]:focus:**:text-slate-950'

// 展示账号菜单；仅在后端授予用量页面权限时显示站内入口，其余账号操作保留原跳转。
export default function WorkspaceUserMenu() {
  const username = useAuth((state) => state.user?.username)
  const navigate = useNavigate()
  const { paths } = useMenu()

  return <DropdownMenu>
    <DropdownMenuTrigger
      type="button"
      aria-label="用户菜单"
      openOnHover
      delay={0}
      closeDelay={120}
      className="flex h-14 w-full cursor-pointer items-center gap-2.5 border-t bg-background px-4 text-left text-[13px] font-normal leading-5 text-slate-700 outline-none transition-colors hover:bg-[#f8f8f9] focus-visible:bg-[#f8f8f9] focus-visible:text-foreground lg:absolute lg:inset-x-0 lg:bottom-0 lg:z-10 lg:group-data-[collapsed=true]/sidebar:justify-center lg:group-data-[collapsed=true]/sidebar:px-2"
    >
      <img src={`${import.meta.env.BASE_URL}avatar.png`} alt="" className="size-8 shrink-0 rounded-full object-cover" />
      <span className="min-w-0 truncate lg:group-data-[collapsed=true]/sidebar:sr-only" title={username}>{username}</span>
      <IconDots aria-hidden className="ml-auto size-4 shrink-0 text-slate-400 lg:group-data-[collapsed=true]/sidebar:hidden" />
    </DropdownMenuTrigger>
    {/* 弹层固定紧凑宽度，收起时仍可读；悬停只改变配色，避免菜单与选项跳动。 */}
    <DropdownMenuContent side="top" align="start" alignOffset={8} sideOffset={8} className="w-[196px] min-w-40 rounded-xl border border-slate-200/80 bg-background p-1.5 shadow-[0_12px_36px_rgba(15,23,42,0.12)] ring-0">
      {paths.has(getMenuPath(USAGE_PATH)) && <DropdownMenuItem className={accountItemClass} onClick={() => navigate(USAGE_PATH)}><IconChartBar aria-hidden />用量统计</DropdownMenuItem>}
      <DropdownMenuItem className={accountItemClass} onClick={() => window.location.assign('/account/password')}><IconEdit aria-hidden />修改密码</DropdownMenuItem>
      <DropdownMenuItem className={accountItemClass} onClick={() => {
        // 主动退出时清除当前会话，直接进入登录页，不把已退出的工作区设为登录后返回目标。
        useAuth.getState().clear()
        window.location.assign('/user/login')
      }}><IconLogout aria-hidden />退出登录</DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
}
