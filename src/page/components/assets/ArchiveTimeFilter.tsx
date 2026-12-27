// 复用主体卡片同款 DropdownMenu，以菜单方式展示创作档案时间筛选。
import ArchiveFilterMenu from './ArchiveFilterMenu'
import type { ArchiveTimeRange } from './archiveTimeRange'

const options: Array<{ value: ArchiveTimeRange; label: string }> = [
  { value: 'all', label: '全部时间' },
  { value: 'today', label: '今天' },
  { value: 'recent', label: '近三天' },
  { value: 'earlier', label: '更早' },
]

// 两个入口共用描边按钮与固定宽度时间菜单，按钮布局由父列表决定；日期与分页仍由父列表协调。
export default function ArchiveTimeFilter({ value, onChange }: {
  value: ArchiveTimeRange
  onChange: (value: ArchiveTimeRange) => void
}) {
  return <ArchiveFilterMenu ariaLabel="创作档案时间" options={options} value={value} onChange={onChange} />
}
