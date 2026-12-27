// 展示带独立日期输入框的时间筛选；父级协调两个日历互斥及草稿提交。
import { useId, useState } from 'react'
import { IconCalendar, IconChevronDown } from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/components/ui/popover'
import { Separator } from '@/components/ui/separator'
import UsageDateField from './UsageDateField'
import { getUsageDateError, getUsageDateLabel, getUsageDatePreset, usageDatePresets, type UsageDateRange } from './usageDateRange'

// 打开恢复已应用条件，开始日历随结束日期限制范围；保留草稿，所有日期操作仅在应用后提交。
export default function UsageDateFilter({ value, onApply }: {
  value: UsageDateRange
  onApply: (value: UsageDateRange) => void
}) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(value)
  const [activeField, setActiveField] = useState<'start' | 'end' | null>(null)
  const errorId = useId()
  const error = getUsageDateError(draft)

  return <Popover open={open} onOpenChange={next => {
    if (next) {
      setDraft(value)
    }
    setActiveField(null)
    setOpen(next)
  }}>
    <PopoverTrigger render={<Button type="button" variant="outline" aria-label={`时间筛选：${getUsageDateLabel(value)}`} className="max-w-full" />}>
      <IconCalendar aria-hidden /><span className="truncate">{getUsageDateLabel(value)}</span><IconChevronDown aria-hidden />
    </PopoverTrigger>
    <PopoverContent align="start" className="w-80 max-w-[calc(100vw-2rem)] gap-3 p-3">
      <PopoverTitle className="sr-only">选择消耗时间</PopoverTitle>
      <div className="flex gap-1" role="group" aria-label="快捷时间范围">
        {usageDatePresets.map(preset => <Button key={preset.value} type="button" size="sm" className="px-2 text-xs"
          variant={draft.preset === preset.value ? 'default' : 'outline'}
          aria-pressed={draft.preset === preset.value}
          onClick={() => {
            setDraft(current => preset.value === 'custom' ? { ...current, preset: 'custom' } : getUsageDatePreset(preset.value))
            setActiveField(null)
          }}
        >{preset.label}</Button>)}
      </div>
      <Separator />
      <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
        <UsageDateField label="开始日期" value={draft.startDate} endDate={draft.endDate} open={activeField === 'start'} errorId={error ? errorId : undefined}
          onOpenChange={next => setActiveField(current => next ? 'start' : current === 'start' ? null : current)}
          onChange={startDate => setDraft(current => ({ ...current, preset: 'custom', startDate }))} />
        <UsageDateField label="结束日期" value={draft.endDate} open={activeField === 'end'} errorId={error ? errorId : undefined}
          onOpenChange={next => setActiveField(current => next ? 'end' : current === 'end' ? null : current)}
          onChange={endDate => setDraft(current => ({ ...current, preset: 'custom', endDate }))} />
      </div>
      {error && <p id={errorId} role="alert" className="text-xs text-destructive">{error}</p>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={() => setOpen(false)}>取消</Button>
        <Button type="button" disabled={!!error} aria-describedby={error ? errorId : undefined} onClick={() => {
          onApply(draft)
          setOpen(false)
        }}>应用</Button>
      </div>
    </PopoverContent>
  </Popover>
}
