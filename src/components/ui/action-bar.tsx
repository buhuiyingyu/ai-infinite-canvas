import * as React from 'react'
import { cn } from 'cn'
import { Button } from '../AppButton'
import { Separator } from './separator'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from './tooltip'

const ActionBarDirection = React.createContext<'horizontal' | 'vertical'>('horizontal')

type ActionBarProps = React.HTMLAttributes<HTMLDivElement> & {
  orientation?: 'horizontal' | 'vertical'
}

// 提供横向或纵向操作条，并将容器 ref 交给调用方。
export function ActionBar({ orientation = 'horizontal', className, children, ref, ...props }: ActionBarProps & { ref?: React.Ref<HTMLDivElement> }) {
  return (
    <ActionBarDirection.Provider value={orientation}>
      <TooltipProvider delay={180}>
        <div {...props} ref={ref} data-slot="action-bar" role="toolbar" aria-orientation={orientation}
          className={cn('flex items-center gap-1 rounded-xl border border-border bg-popover p-1.5 text-muted-foreground shadow-sm pointer-events-auto', orientation === 'vertical' ? 'flex-col' : 'flex-wrap justify-center', className)}>
          {children}
        </div>
      </TooltipProvider>
    </ActionBarDirection.Provider>
  )
}

type ActionBarButtonProps = Omit<React.ComponentProps<typeof Button>, 'size'> & {
  label: string
  iconOnly?: boolean
}

// 根据操作条方向展示按钮提示，并将按钮 ref 交给调用方。
export function ActionBarButton({ label, iconOnly = true, variant = 'ghost', className, children, ref, ...props }: ActionBarButtonProps & { ref?: React.Ref<HTMLButtonElement> }) {
  const orientation = React.useContext(ActionBarDirection)
  const wrapped = Boolean(props.disabled || props.loading)
  const button = (
    <Button {...props} ref={ref} type="button" variant={variant} size={iconOnly ? 'icon' : 'default'}
      aria-label={label} className={cn('aria-expanded:bg-accent aria-expanded:text-accent-foreground', className)}>
      {props.loading && iconOnly ? null : children}
    </Button>
  )
  return (
    <Tooltip>
      <TooltipTrigger key={wrapped ? 'wrapped' : 'direct'} data-slot={wrapped ? 'tooltip-trigger' : 'button'}
        render={wrapped ? <span className="inline-flex">{button}</span> : button} />
      <TooltipContent side={orientation === 'vertical' ? 'right' : 'top'} sideOffset={10}>{label}</TooltipContent>
    </Tooltip>
  )
}

// 根据操作条方向渲染对应方向的分隔线。
export function ActionBarSeparator() {
  const orientation = React.useContext(ActionBarDirection)
  return <Separator orientation={orientation === 'horizontal' ? 'vertical' : 'horizontal'}
    className={orientation === 'horizontal' ? 'mx-1 h-4 w-px self-center max-sm:hidden' : 'my-1 h-px w-4'} />
}
