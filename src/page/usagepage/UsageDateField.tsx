// 组合 shadcn Input、Popover 和 Calendar，支持直接输入与单日选择；开关由父级协调互斥。
import { useId, useRef, useState } from 'react'
import { clamp, format, startOfDay, startOfMonth } from 'date-fns'
import { zhCN } from 'react-day-picker/locale'
import { IconCalendar } from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Calendar } from '@/components/ui/calendar'
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/components/ui/popover'
import UsageCalendarNav from './UsageCalendarNav'
import { getUsageCalendarBounds, parseUsageDate } from './usageDateRange'

// 按结束日期限制开始日历的 180 天窗口；快捷选择今天保持展开，普通网格选日后关闭。
export default function UsageDateField({ label, value, endDate, open, errorId, onOpenChange, onChange }: {
  label: string
  value: string
  endDate?: string
  open: boolean
  errorId?: string
  onOpenChange: (open: boolean) => void
  onChange: (value: string) => void
}) {
  const id = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const anchorRef = useRef<HTMLDivElement>(null)
  const popupRef = useRef<HTMLDivElement>(null)
  const [month, setMonth] = useState(new Date())
  const [focusCalendar, setFocusCalendar] = useState(false)
  const selected = parseUsageDate(value)
  const today = startOfDay(new Date())
  const bounds = getUsageCalendarBounds(endDate, today)
  const selectableDate = selected && bounds && selected >= bounds.min && selected <= bounds.max ? selected : undefined
  // 结束日期可能在另一个输入框中被修改；显示月份同步收回有效范围，但保留原始输入。
  const visibleMonth = bounds ? clamp(month, { start: startOfMonth(bounds.min), end: startOfMonth(bounds.max) }) : today
  // 快捷选日与网格共用日级边界，避免结束日期在同月但早于今天时选出倒置范围。
  const todayDisabled = !bounds || today < bounds.min || today > bounds.max

  // 展开定位到有效选中日期或可选范围末端；无有效结束日期时只展示禁选日历。
  function changeOpen(next: boolean) {
    if (next && !open) setMonth(selectableDate || bounds?.max || today)
    onOpenChange(next)
  }

  // 普通网格选日回填所属字段并关闭日历、还焦点；查询仍由外层“应用”提交。
  function selectDate(date: Date | undefined) {
    if (date) {
      onChange(format(date, 'yyyy-MM-dd'))
      changeOpen(false)
      inputRef.current?.focus()
    }
  }

  return <div className="min-w-0 space-y-2">
    <Label htmlFor={id}>{label}</Label>
    <Popover open={open} onOpenChange={changeOpen}>
      <div ref={anchorRef} className="relative">
        <Input ref={inputRef} id={id} value={value} placeholder="YYYY-MM-DD" autoComplete="off" maxLength={10}
          className="pr-8 tabular-nums" aria-invalid={!!value && !selectableDate} aria-describedby={errorId}
          aria-haspopup="dialog" aria-expanded={open}
          onClick={() => { setFocusCalendar(false); changeOpen(true) }}
          onChange={event => {
            const next = event.target.value
            onChange(next)
            const date = parseUsageDate(next)
            if (date && bounds && date >= bounds.min && date <= bounds.max) setMonth(date)
          }}
          onKeyDown={event => {
            if (event.key === 'ArrowDown') {
              event.preventDefault()
              setFocusCalendar(true)
              if (open) popupRef.current?.querySelector<HTMLButtonElement>('[data-slot="calendar"] button[tabindex="0"]')?.focus()
              else changeOpen(true)
            } else if (event.key === 'Escape' && open) {
              // 输入框位于子浮层外，先消耗 Esc 关闭所属日历，避免同时关闭外层筛选。
              event.preventDefault()
              event.stopPropagation()
              changeOpen(false)
            }
          }}
        />
        <PopoverTrigger render={<Button type="button" variant="ghost" size="icon-sm" aria-label={`选择${label}`} className="absolute top-0.5 right-0.5" />}
          onPointerDown={() => setFocusCalendar(true)} onKeyDown={() => setFocusCalendar(true)}
        ><IconCalendar aria-hidden /></PopoverTrigger>
      </div>
      <PopoverContent ref={popupRef} anchor={anchorRef} align="start" className="w-auto p-0"
        initialFocus={focusCalendar ? true : false}
        finalFocus={interaction => interaction === 'keyboard' ? inputRef.current : false}
      >
        <PopoverTitle className="sr-only">选择{label}</PopoverTitle>
        {/* 清空由输入框承担；重复点击已选日期仍确认并关闭日历，不切换为未选择。 */}
        <Calendar mode="single" required locale={zhCN} selected={selectableDate} month={visibleMonth} onMonthChange={setMonth}
          autoFocus={focusCalendar} weekStartsOn={0} className="[--cell-size:--spacing(9)]"
          classNames={{
            day: 'group/day relative size-9 p-0 text-center select-none',
            day_button: 'mx-auto size-7 min-w-7 group-data-[focused=true]/day:ring-0 focus-visible:ring-0 data-[selected-single=false]:focus-visible:bg-muted',
            // 今日提示仅绘制在未选中的日期按钮上，避免网格灰底扩大选中背景。
            today: '[&:not([data-selected=true])>button]:bg-muted [&:not([data-selected=true])>button]:text-foreground',
          }}
          startMonth={bounds?.min || today} endMonth={bounds?.max || today}
          disabled={bounds ? [{ before: bounds.min }, { after: bounds.max }] : true}
          components={{ Nav: UsageCalendarNav }}
          onSelect={selectDate}
        />
        <div className="border-t p-1">
          <Button type="button" variant="link" size="sm" className="w-full hover:no-underline" aria-label="选择今天"
            disabled={todayDisabled} onClick={() => {
              // 保持浮层展开，同时定位今天所在月份，让回填后的选中态立即可见。
              setMonth(today)
              onChange(format(today, 'yyyy-MM-dd'))
            }}>今天</Button>
        </div>
        {endDate !== undefined && !bounds && <p className="px-2 pb-2 text-xs text-muted-foreground">请先填写有效的结束日期</p>}
      </PopoverContent>
    </Popover>
  </div>
}
