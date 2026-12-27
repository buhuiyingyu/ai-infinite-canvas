import { cn } from 'cn'
import type { ComponentPropsWithRef } from 'react'

export type InlinePanelProps = ComponentPropsWithRef<'div'> & { padding?: 'compact' | 'default' }
// 根据间距参数渲染轻量内容容器，并将 ref 传给原生元素。
export function InlinePanel({ className, padding = 'default', ref, ...props }: InlinePanelProps) {
  return <div ref={ref} className={cn('rounded-none bg-muted border-0 shadow-none', padding === 'compact' ? 'p-2' : 'p-3', className)} {...props} />
}
