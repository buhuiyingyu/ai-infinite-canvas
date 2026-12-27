// 用 shadcn 按钮扩展日期字段日历的月／年导航，不接管日期网格与选择行为。
import { addYears, startOfMonth } from 'date-fns'
import { useDayPicker, type NavProps } from 'react-day-picker'
import { IconChevronLeft, IconChevronRight, IconChevronsLeft, IconChevronsRight } from '@tabler/icons-react'
import { Button } from '@/components/ui/button'

// 保留月份回调；年导航同时遵守日历起止月份，避免跳出开始日期的 180 天窗口。
export default function UsageCalendarNav({ onPreviousClick, onNextClick, previousMonth, nextMonth, ...props }: NavProps) {
  const { months, goToMonth, dayPickerProps } = useDayPicker()
  const month = months[0].date
  const previousYear = addYears(month, -1)
  const nextYear = addYears(month, 1)
  const previousYearDisabled = month.getFullYear() <= 1 || (dayPickerProps.startMonth !== undefined && previousYear < startOfMonth(dayPickerProps.startMonth))
  const nextYearDisabled = month.getFullYear() >= 9999 || (dayPickerProps.endMonth !== undefined && nextYear > startOfMonth(dayPickerProps.endMonth))
  return <nav {...props}>
    <div className="flex">
      <Button type="button" variant="ghost" size="icon-sm" aria-label="前往上一年" disabled={previousYearDisabled} onClick={() => goToMonth(previousYear)}><IconChevronsLeft aria-hidden /></Button>
      <Button type="button" variant="ghost" size="icon-sm" aria-label="前往上个月" disabled={!previousMonth} onClick={onPreviousClick}><IconChevronLeft aria-hidden /></Button>
    </div>
    <div className="flex">
      <Button type="button" variant="ghost" size="icon-sm" aria-label="前往下个月" disabled={!nextMonth} onClick={onNextClick}><IconChevronRight aria-hidden /></Button>
      <Button type="button" variant="ghost" size="icon-sm" aria-label="前往下一年" disabled={nextYearDisabled} onClick={() => goToMonth(nextYear)}><IconChevronsRight aria-hidden /></Button>
    </div>
  </nav>
}
