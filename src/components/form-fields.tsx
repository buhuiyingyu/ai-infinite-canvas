// 为业务表单组合标签、说明、错误提示及项目常用输入控件。
import * as React from 'react'
import { cn } from 'cn'
import { Input } from './ui/input'
import { Textarea } from './ui/textarea'
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from './ui/select'

type FieldProps = { label?: React.ReactNode; description?: React.ReactNode; error?: React.ReactNode; children: React.ReactNode; className?: string }

// 组合业务表单字段的名称、内容、说明和错误提示。
export function Field({ label, description, error, children, className }: FieldProps) {
  return <label data-slot="field" className={cn('grid gap-2 text-sm', className)}>{label && <span className="font-medium">{label}</span>}{children}{description && <span className="text-xs text-muted-foreground">{description}</span>}{error && <span role="alert" className="text-xs text-destructive">{error}</span>}</label>
}

type FieldDetails = Omit<FieldProps, 'children'>

// 渲染带标签和辅助内容的文本输入，并将 ref 传给原生输入框。
export function InputField({ label, description, error, leading, trailing, className, ref, ...props }: React.ComponentProps<typeof Input> & FieldDetails & { leading?: React.ReactNode; trailing?: React.ReactNode }) {
  return <Field label={label} description={description} error={error}><div className="relative">{leading && <span className="pointer-events-none absolute inset-y-0 left-2 flex items-center text-muted-foreground">{leading}</span>}<Input ref={ref} aria-invalid={Boolean(error) || undefined} className={cn(leading && 'pl-8', trailing && 'pr-8', className)} {...props} />{trailing && <span className="absolute inset-y-0 right-2 flex items-center">{trailing}</span>}</div></Field>
}

// 渲染带标签和错误提示的多行输入，并将 ref 传给原生文本域。
export function TextareaField({ label, description, error, ref, ...props }: React.ComponentProps<typeof Textarea> & FieldDetails) {
  return <Field label={label} description={description} error={error}><Textarea ref={ref} aria-invalid={Boolean(error) || undefined} {...props} /></Field>
}

type Option = string | { value: string; label: React.ReactNode; disabled?: boolean } | { group?: string; items: Array<string | { value: string; label: React.ReactNode; disabled?: boolean }> }
type SelectFieldProps = FieldDetails & { options: Option[]; value?: string | null; defaultValue?: string | null; onValueChange?: (value: string | null) => void; disabled?: boolean; placeholder?: React.ReactNode; className?: string; style?: React.CSSProperties; title?: string }

// 将业务选项映射到 Base UI 选择器，并保留分组及禁用状态。
export function SelectField({ label, description, error, options, className, style, placeholder, ...props }: SelectFieldProps) {
  const items = options.flatMap(item => typeof item === 'object' && 'items' in item ? item.items : [item])
  // 将字符串或对象选项转换为可渲染的菜单项。
  const renderItem = (item: (typeof items)[number]) => {
    const value = typeof item === 'string' ? item : item.value
    return <SelectItem key={value} value={value} disabled={typeof item === 'object' && item.disabled}>{typeof item === 'string' ? item : item.label}</SelectItem>
  }
  return <Field label={label} description={description} error={error}><Select items={items.map(item => typeof item === 'string' ? { value: item, label: item } : item)} {...props}><SelectTrigger className={cn('w-full', className)} style={style} aria-invalid={Boolean(error) || undefined}><SelectValue placeholder={placeholder} /></SelectTrigger><SelectContent>{options.map((item, index) => typeof item === 'object' && 'items' in item ? <SelectGroup key={item.group ?? index}>{item.group && <SelectLabel>{item.group}</SelectLabel>}{item.items.map(renderItem)}</SelectGroup> : renderItem(item))}</SelectContent></Select></Field>
}
