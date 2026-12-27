// 展示后端提供的任务与模型选项，按任务分组联动，不维护业务枚举。
import type { UsageFilters as FiltersData } from '@/api/usage'
import { useId, useRef } from 'react'
import { IconChevronDown, IconX } from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { UsageResult } from './useUsageData'

// 本页仅以文字和底色表示选中；隐藏官方视觉对勾，保留选中语义和键盘行为。
const optionClassName = 'h-8 rounded-md px-2 py-1 [&>span.absolute]:hidden! data-selected:bg-primary/8 data-selected:text-primary data-selected:focus:bg-primary/8 data-selected:**:text-primary!'

// 任务单选、模型标签多选，选项均来自后端；加载时禁用控件，筛选状态由页面统一管理。
export default function UsageFilters({ result, task, modelCodes, onTaskChange, onModelChange, onRetry }: {
  result: UsageResult<FiltersData> | null
  task: string
  modelCodes: string[]
  onTaskChange: (value: string) => void
  onModelChange: (value: string[]) => void
  onRetry: () => void
}) {
  const data = result?.data
  const models = data ? (task === '' ? data.models : data.models_by_task_type[task]) : null
  // Base UI 的 SelectValue 从 items 解析标签；只挂载菜单项会在关闭后显示原始编码。
  const taskItems = [{ value: '', label: '全部任务' }, ...(data ? data.task_types : [])]
  const modelItems = [{ value: '', label: '全部模型' }, ...(models === null ? [] : models.map(item => ({ value: item.model_code, label: item.model_name })))]

  return <>
    <Select items={taskItems} value={task} disabled={!data} onValueChange={value => { if (value !== null) onTaskChange(value) }}>
      <SelectTrigger aria-label="任务筛选" className="w-48 max-w-full rounded-md data-placeholder:text-foreground [&>svg:last-child]:hidden"><SelectValue placeholder="全部任务" /><IconChevronDown aria-hidden /></SelectTrigger>
      <SelectContent align="start" alignItemWithTrigger={false} className="rounded-md p-1 [&_[role=listbox]]:space-y-1">
        {taskItems.map(item => <SelectItem key={item.value} value={item.value} className={optionClassName}>
          {item.label}
        </SelectItem>)}
      </SelectContent>
    </Select>
    <UsageModelFilter items={modelItems} modelCodes={modelCodes} disabled={!data} onChange={onModelChange} />
    {result?.error && <div role="alert" className="flex items-center gap-2 text-xs text-destructive">
      <span>筛选项加载失败：{result.error}</span><Button variant="outline" size="sm" onClick={onRetry}>重试筛选项</Button>
    </div>}
  </>
}

// 管理模型多选标签、折叠提示与可滚动的选项列表，按钮与菜单触发器平级。
function UsageModelFilter({ items, modelCodes, disabled, onChange }: {
  items: { value: string; label: string }[]
  modelCodes: string[]
  disabled: boolean
  onChange: (value: string[]) => void
}) {
  const selectedItems = modelCodes.map(code => items.find(item => item.value === code)!)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const overflowTooltipId = useId()

  // 空字符串只在菜单中表示“全部”；选择具体模型时移除它，点击“全部”时清空业务数组。
  function changeModels(values: string[]) {
    onChange(values.includes('') && modelCodes.length > 0 ? [] : values.filter(value => value !== ''))
  }

  // 删除标签前把焦点交还筛选器，避免键盘用户在按钮卸载后丢失操作位置。
  function removeModel(code: string) {
    triggerRef.current?.focus()
    onChange(modelCodes.filter(value => value !== code))
  }

  // 清空全部已选模型并保留筛选焦点，沿用页面的不限模型查询与页码重置。
  function clearModels() {
    triggerRef.current?.focus()
    onChange([])
  }

  return <Select multiple items={items} value={modelCodes.length === 0 ? [''] : modelCodes} disabled={disabled} onValueChange={changeModels}>
    <div className="relative flex h-8 w-max min-w-[min(12rem,100%)] max-w-full flex-none items-center" role="group" aria-label="已选模型">
      <SelectTrigger ref={triggerRef} aria-label="模型筛选" className={modelCodes.length === 0
        ? 'w-48 max-w-full rounded-md data-placeholder:text-foreground [&>svg:last-child]:hidden'
        : 'absolute inset-0 size-full rounded-md p-0 data-popup-open:border-primary data-popup-open:ring-1 data-popup-open:ring-primary/20 [&>svg:last-child]:hidden'}>
        <SelectValue className={modelCodes.length > 0 ? 'sr-only' : undefined} placeholder="全部模型">
          {modelCodes.length > 0 ? selectedItems.map(item => item.label).join('、') : undefined}
        </SelectValue>
        {modelCodes.length === 0 && <IconChevronDown aria-hidden />}
      </SelectTrigger>
      {modelCodes.length > 0 && <div className="pointer-events-none relative flex min-w-0 items-center gap-1 p-1 pr-8">
        {selectedItems.slice(0, 3).map(item => <span key={item.value} className="flex h-6 min-w-0 items-center rounded-sm bg-muted pl-2 text-xs">
          <span className="truncate" aria-hidden>{item.label}</span>
          <Button type="button" variant="ghost" size="icon" disabled={disabled} aria-label={`移除模型：${item.label}`} title={item.label}
            className="pointer-events-auto size-6 shrink-0 rounded-sm text-muted-foreground hover:text-foreground"
            onClick={() => removeModel(item.value)}>
            <IconX aria-hidden className="size-3" />
          </Button>
        </span>)}
        {modelCodes.length > 3 && <Tooltip>
          <TooltipTrigger delay={200} render={<Button type="button" variant="ghost" size="xs" disabled={disabled}
            aria-label={`其余 ${modelCodes.length - 3} 个已选模型`}
            aria-describedby={overflowTooltipId}
            className="pointer-events-auto h-6 shrink-0 rounded-sm bg-muted px-2 text-xs font-normal"
            onClick={() => triggerRef.current?.click()} />}>
            +{modelCodes.length - 3}
          </TooltipTrigger>
          <TooltipContent id={overflowTooltipId} role="tooltip" side="top" className="max-w-[min(24rem,calc(100vw-2rem))]">
            <ul className="space-y-1 break-words">
              {selectedItems.slice(3).map(item => <li key={item.value}>{item.label}</li>)}
            </ul>
          </TooltipContent>
        </Tooltip>}
      </div>}
      {modelCodes.length > 0 && <Button type="button" variant="ghost" size="icon" disabled={disabled} aria-label="清空模型筛选" title="清空模型筛选"
        className="absolute right-1 size-6 rounded-sm text-muted-foreground hover:text-foreground" onClick={clearModels}>
        <IconX aria-hidden className="size-3.5" />
      </Button>}
    </div>
    {/* 覆盖 Base UI 的隐藏规则，支持滑块伪元素时用 auto 保留全局配色和交互态。 */}
    <SelectContent align="start" alignItemWithTrigger={false} className="max-w-[calc(100vw-2rem)] overflow-hidden rounded-md p-1 [&>div:not([role=listbox])]:hidden [&_[role=listbox]]:max-h-[min(20rem,calc(var(--available-height)-0.5rem))] [&_[role=listbox]]:space-y-1 [&_[role=listbox]]:overflow-y-auto [&_[role=listbox]]:overscroll-contain [&_[role=listbox]]:[scrollbar-gutter:stable] [&_[role=listbox]]:[scrollbar-width:thin]! supports-[selector(::-webkit-scrollbar)]:[&_[role=listbox]]:[scrollbar-width:auto]! [&_[role=listbox]::-webkit-scrollbar]:block!">
      {items.map(item => <SelectItem key={item.value} value={item.value} className={optionClassName}>
        {item.label}
      </SelectItem>)}
    </SelectContent>
  </Select>
}
