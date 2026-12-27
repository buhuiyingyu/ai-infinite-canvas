// 为业务单选模式组合 Base UI ToggleGroup 与项目按钮样式。
import * as React from 'react'
import { ToggleGroup as ToggleGroupPrimitive } from '@base-ui/react/toggle-group'
import { Toggle as TogglePrimitive } from '@base-ui/react/toggle'
import { cn } from 'cn'
import { buttonVariants } from './ui/button'

type Choice = string | { value: string; label: React.ReactNode; disabled?: boolean }
type ChoiceGroupProps = { options: Choice[]; value?: string; onValueChange?: (value: string) => void; disabled?: boolean; className?: string; style?: React.CSSProperties }

// 仅在选中有效值时通知调用方，避免业务单选状态被清空。
export function ChoiceGroup({ options, value, onValueChange, className, style, disabled }: ChoiceGroupProps) {
  return <ToggleGroupPrimitive disabled={disabled} value={value ? [value] : []} onValueChange={values => { if (values[0]) onValueChange?.(values[0]) }} className={cn('inline-flex flex-wrap gap-1 rounded-lg bg-muted p-1', className)} style={style}>{options.map(option => { const item = typeof option === 'string' ? { value: option, label: option } : option; return <TogglePrimitive key={item.value} value={item.value} disabled={item.disabled} className={buttonVariants({ variant: 'ghost', size: 'sm', className: 'data-pressed:bg-background data-pressed:text-foreground' })}>{item.label}</TogglePrimitive> })}</ToggleGroupPrimitive>
}
