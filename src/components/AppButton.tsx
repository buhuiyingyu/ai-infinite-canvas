// 在官方 shadcn Button 外组合项目加载态和业务选中态。
import { IconLoader2 } from '@tabler/icons-react'
import type { ComponentProps } from 'react'
import { Button as ShadcnButton } from './ui/button'
import { cn } from 'cn'

type AppButtonProps = ComponentProps<typeof ShadcnButton> & { loading?: boolean }

// 加载时阻止重复提交，保留按钮文字并通知辅助技术当前忙碌状态。
export function Button({ loading = false, disabled, children, className, ...props }: AppButtonProps) {
  return <ShadcnButton {...props} disabled={disabled || loading} aria-busy={loading || undefined}
    className={cn('aria-pressed:bg-accent aria-pressed:text-accent-foreground', className)}>
    {loading && <IconLoader2 aria-hidden className="animate-spin" />}{children}
  </ShadcnButton>
}
