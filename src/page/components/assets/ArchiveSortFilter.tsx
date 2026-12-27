// 在空间页与画布浮层复用创建时间排序菜单，查询与分页由父列表协调。
import ArchiveFilterMenu from './ArchiveFilterMenu'
import type { AssetPageRequest } from '@/api/assets'

type SortOrder = NonNullable<AssetPageRequest['sortOrder']>

const options: Array<{ value: SortOrder; label: string }> = [
  { value: 'desc', label: '最近生成' },
  { value: 'asc', label: '最早生成' },
]

// 两个入口共用描边按钮与固定宽度排序菜单，按钮布局由父列表决定；保留受控单选回调。
export default function ArchiveSortFilter({ value, onChange }: {
  value: SortOrder
  onChange: (value: SortOrder) => void
}) {
  return <ArchiveFilterMenu ariaLabel="创作档案排序" options={options} value={value} onChange={onChange} />
}
