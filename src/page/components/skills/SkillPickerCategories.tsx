// Skill 选择面板的接口分类导航；仅展示服务端条目，窄屏改为横向滚动。
import { IconCheck } from '@tabler/icons-react'
import { cn } from 'cn'
import type { SkillCategory } from '@/api/skills'

type Props = {
  categories: SkillCategory[]
  value: string | null
  loading: boolean
  error: boolean
  onChange: (value: string) => void
}

// 原样保留分类名称、顺序与值；灰色分类仍可查询，搜索期间不显示任何选中项。
export function SkillPickerCategories({ categories, value, loading, error, onChange }: Props) {
  return <nav aria-label="Skill 分类" className="skill-picker-categories skill-categories min-h-0 overflow-y-auto overscroll-contain border-r border-[#e4e8ee] pr-2 [scrollbar-width:thin] max-[680px]:flex max-[680px]:gap-1 max-[680px]:overflow-x-auto max-[680px]:overflow-y-hidden max-[680px]:border-r-0 max-[680px]:border-b max-[680px]:pr-0 max-[680px]:pb-2">
    {!categories.length && (loading
      ? <div aria-label="正在加载分类" className="grid gap-2 motion-safe:animate-pulse max-[680px]:flex">{[0, 1, 2, 3].map(index => <span key={index} className="h-[38px] min-w-20 rounded-lg bg-[#f6f8fb]" />)}</div>
      : <p className="px-2 py-3 text-xs text-muted-foreground">{error ? '分类加载失败' : '暂无分类'}</p>)}
    {categories.map(category => <button type="button" key={category.value} aria-pressed={value === category.value}
      data-disabled={category.disabled || undefined} aria-description={category.disabled ? '当前模式下无可用 Skill' : undefined}
      title={category.disabled ? category.label + '：当前模式下无可用 Skill' : category.label}
      onClick={() => onChange(category.value)}
      className={cn('mb-0.5 flex h-[38px] w-full items-center gap-2 rounded-[10px] px-2.5 text-left text-[13px] text-[#30333b] outline-none hover:bg-[#f6f8fb] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary data-disabled:opacity-50 max-[680px]:mb-0 max-[680px]:w-auto max-[680px]:max-w-48 max-[680px]:shrink-0',
        value === category.value && 'bg-[#efe9ff] font-medium text-[#7851ed] hover:bg-[#efe9ff]')}>
      {value === category.value ? <IconCheck size={14} className="shrink-0" aria-hidden /> : <span className="w-3.5 shrink-0 text-center" aria-hidden>·</span>}
      <span className="truncate">{category.label}</span>
    </button>)}
  </nav>
}
