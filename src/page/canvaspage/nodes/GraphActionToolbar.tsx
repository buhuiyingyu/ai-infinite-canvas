import { Fragment } from 'react'
import { Button } from '@/components/AppButton'
import { Hint } from '@/components/ui/hint'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import type { GroupSelectionActionModule, NodeActionModule, ToolbarAction, ToolbarLeafAction } from './function/types'
import { useTablerIcon, TablerIcon } from '@/components/TablerIcon'
import { NodeTopToolbar } from './NodeShell'

type ActionState = { disabled?: boolean; reason?: string; loading?: boolean }

type ToolbarOptions<Handler extends NodeActionModule | GroupSelectionActionModule> = {
  activeActionId?: string
  prompt?: string
  promptKind?: 'description'
  viewOnly?: boolean
  getActionState?: (action: ToolbarAction<Handler>) => ActionState
  onAction: (action: ToolbarLeafAction<Handler>) => void
}

// 按钮与菜单只展示接口指定的图标，纯图标按钮在加载成功后才收窄。
function GraphToolbarItem<Handler extends NodeActionModule | GroupSelectionActionModule>({ action, activeActionId, prompt, promptKind, viewOnly = false, getActionState, onAction }: ToolbarOptions<Handler> & { action: ToolbarAction<Handler> }) {
  const Icon = useTablerIcon(action.icon)
  // 读取父级的即时执行状态，避免图标加载缓存影响按钮权限与加载态。
  const stateOf = (action: ToolbarAction<Handler>): ActionState => getActionState?.(action) || {}
  // 只读、业务禁用或正在执行时阻止动作，图标下载本身不禁用操作。
  const disabled = (action: ToolbarAction<Handler>) => {
    const state = stateOf(action)
    return viewOnly || state.disabled === true || Boolean(state.reason) || state.loading === true
  }
  // 点击时再次检查状态，然后转交原来的动作分发。
  const activate = (action: ToolbarLeafAction<Handler>) => {
    if (!disabled(action)) onAction(action)
  }
  const state = stateOf(action)
  const label = activeActionId === action.id ? action.activeLabel || action.label : action.label
  // 提示词按钮由绑定模块提供专用工具栏组件，其他按钮沿用通用点击流程。
  const Toolbar = action.type === 'action' && 'Toolbar' in action.handlerFile ? action.handlerFile.Toolbar : undefined
  if (Toolbar) return <Toolbar prompt={prompt} promptKind={promptKind} label={label} icon={Icon ? <Icon size={16} aria-hidden /> : null} display={action.display || 'icon-label'} disabled={state.disabled === true} />
  if (action.type === 'menu') return <DropdownMenu>
    <DropdownMenuTrigger render={<Button variant="ghost" size="sm" type="button" className="nodrag nopan" disabled={disabled(action)} title={state.reason} />}>
      {Icon && <Icon size={16} aria-hidden />}{label}
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" sideOffset={8}>
      {action.items.map(item => <DropdownMenuItem key={item.id} disabled={disabled(action) || disabled(item)} title={stateOf(item).reason} onClick={() => activate(item)}>
        <span className="inline-flex items-center gap-2"><TablerIcon name={item.icon} size={16} aria-hidden />{activeActionId === item.id ? item.activeLabel || item.label : item.label}</span>
      </DropdownMenuItem>)}
    </DropdownMenuContent>
  </DropdownMenu>
  const reason = state.reason
  // 图标尚未就绪或加载失败时保留文字，避免产生没有可见内容的按钮。
  if (action.display === 'icon') {
    const button = <span tabIndex={disabled(action) ? 0 : undefined} className="inline-flex">
      <Button variant="ghost" size={Icon ? 'icon-sm' : 'sm'} data-icon-only={Icon ? '' : undefined} type="button" aria-label={label} className="nodrag nopan" disabled={disabled(action)} loading={state.loading} onClick={() => activate(action)}>{Icon ? <Icon size={16} aria-hidden /> : label}</Button>
    </span>
    // 只去掉指定图标的按钮名称提示；业务禁用原因仍可查看。
    if (!reason && (action.id === 'preview' || action.id === 'download')) return button
    return <Hint content={reason || label} side="bottom">{button}</Hint>
  }
  return <Button variant="ghost" size="sm" type="button" className="nodrag nopan" disabled={disabled(action)} loading={state.loading} title={reason} onMouseDown={action.type === 'action' && 'onMouseDown' in action.handlerFile ? action.handlerFile.onMouseDown : undefined} onClick={() => activate(action)}>
    {Icon && <Icon size={16} aria-hidden />}{label}
  </Button>
}

// 按配置顺序组合各类节点的顶部操作项，外框与按钮样式由 NodeTopToolbar 统一提供。
export function GraphActionToolbar<Handler extends NodeActionModule | GroupSelectionActionModule>({ actions, ...options }: ToolbarOptions<Handler> & { actions: readonly ToolbarAction<Handler>[] }) {
  return <NodeTopToolbar>
    {actions.map((action, index) => <Fragment key={action.id}>
      {index > 0 && action.dividerBefore && <div className="top-toolbar-divider mx-[3px] h-[14px] w-px shrink-0 bg-white/[0.22]" aria-hidden />}
      <GraphToolbarItem action={action} {...options} />
    </Fragment>)}
  </NodeTopToolbar>
}
