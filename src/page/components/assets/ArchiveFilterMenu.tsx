// 空间页和画布浮层中，创作档案的排序与时间筛选共用同一套受控单选菜单。
import { IconChevronDown } from '@tabler/icons-react'
import './archiveFilters.less'
import { Button } from '@/components/AppButton'
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'

type Props<T extends string> = {
  ariaLabel: string
  options: ReadonlyArray<{ value: T; label: string }>
  value: T
  onChange: (value: T) => void
}

// 展示当前选项并在点击后关闭菜单，具体选项与查询条件由各筛选入口提供。
export default function ArchiveFilterMenu<T extends string>({ ariaLabel, options, value, onChange }: Props<T>) {
  return <DropdownMenu>
    <DropdownMenuTrigger render={<Button type="button" variant="secondary" size="lg" aria-label={ariaLabel} className="space-archive-filter-trigger justify-between">
      {options.find(option => option.value === value)?.label}<IconChevronDown aria-hidden className="size-3" />
    </Button>} />
    <DropdownMenuContent align="end" className="space-archive-filter-menu">
      <DropdownMenuRadioGroup value={value} onValueChange={(next: T) => onChange(next)}>
        {options.map(option => <DropdownMenuRadioItem key={option.value} value={option.value} closeOnClick>{option.label}</DropdownMenuRadioItem>)}
      </DropdownMenuRadioGroup>
    </DropdownMenuContent>
  </DropdownMenu>
}
