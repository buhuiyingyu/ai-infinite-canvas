import { Card } from '@/components/ui/card'
import { cn } from 'cn'
import type { ComponentPropsWithRef } from 'react'

export type PanelCardProps = ComponentPropsWithRef<'div'> & { padding?: 'compact' | 'default' | 'comfortable' }
// 根据间距参数渲染面板卡片，并将 ref 传给底层卡片。
export function PanelCard({ className, padding = 'default', ref, ...props }: PanelCardProps) {
  return <Card ref={ref} className={cn('tc-panel-card', padding === 'compact' ? 'p-3' : padding === 'comfortable' ? 'p-6' : 'p-4', className)} {...props} />
}
