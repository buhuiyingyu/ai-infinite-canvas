// 管理日期草稿、本地自然日范围及用量接口的 UTC 时间边界。
import { differenceInCalendarDays, endOfDay, format, isValid, parseISO, startOfDay, subDays } from 'date-fns'
import type { UsageTimeQuery } from '@/api/usage'

export const usageDatePresets = [
  { value: 'today', label: '今天' },
  { value: 'week', label: '近 7 天' },
  { value: 'month', label: '近 30 天' },
  { value: 'custom', label: '自定义时间' },
] as const

export type UsageDatePreset = typeof usageDatePresets[number]['value']
export type UsageDateRange = {
  preset: UsageDatePreset
  startDate: string
  endDate: string
}

// 按浏览器本地自然日生成包含今天的快捷范围；自定义由界面保留原有日期，不在此生成。
export function getUsageDatePreset(preset: Exclude<UsageDatePreset, 'custom'>, now = new Date()): UsageDateRange {
  const days = preset === 'week' ? 6 : preset === 'month' ? 29 : 0
  return { preset, startDate: format(subDays(now, days), 'yyyy-MM-dd'), endDate: format(now, 'yyyy-MM-dd') }
}

// 严格解析用户键入的本地日期；保留不完整或非法输入供用户继续编辑，不自动修正日期。
export function parseUsageDate(value: string): Date | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000-')) return undefined
  const date = parseISO(value)
  return isValid(date) ? date : undefined
}

// 开始日历按结束日期提供含首尾 180 天的范围；未传结束日期时供结束日历选择历史日期。
// 结束日期为空、非法或晚于今天时不生成开始日历范围，避免使用猜测的日期锚点。
export function getUsageCalendarBounds(endDate?: string, now = new Date()): { min: Date; max: Date } | null {
  const earliest = parseISO('0001-01-01')
  const today = startOfDay(now)
  if (endDate === undefined) return { min: earliest, max: today }
  const end = parseUsageDate(endDate)
  if (!end || end > today) return null
  const start = subDays(end, 179)
  return { min: start < earliest ? earliest : start, max: end }
}

// 校验日期与页面范围规则：最晚今天，包含开始和结束日期最多 180 个自然日。
export function getUsageDateError(range: UsageDateRange, now = new Date()): string | null {
  if (!range.startDate || !range.endDate) return '请选择开始日期和结束日期'
  const start = parseUsageDate(range.startDate)
  const end = parseUsageDate(range.endDate)
  if (!start || !end) return '请输入有效日期（YYYY-MM-DD）'
  if (range.startDate > range.endDate) return '开始日期不能晚于结束日期'
  if (range.endDate > format(now, 'yyyy-MM-dd')) return '日期不能晚于今天'
  // 自然日差不受夏令时的一天 23／25 小时影响；加一以计入首尾两天。
  if (differenceInCalendarDays(end, start) + 1 > 180) return '日期范围最多 180 天（含开始和结束日期）'
  return null
}

// 为已应用条件生成按钮文案；自定义单日范围只显示一个日期。
export function getUsageDateLabel(range: UsageDateRange): string {
  if (range.preset === 'custom') {
    return range.startDate === range.endDate ? range.startDate : `${range.startDate} 至 ${range.endDate}`
  }
  return usageDatePresets.find(item => item.value === range.preset)!.label
}

// 仅转换已经通过输入校验的日期；本地日初与日末直接转为 UTC ISO 字符串，保留原生毫秒精度。
export function getUsageTimeQuery(range: UsageDateRange): UsageTimeQuery {
  return {
    start_time: parseISO(range.startDate).toISOString(),
    end_time: endOfDay(parseISO(range.endDate)).toISOString(),
  }
}
