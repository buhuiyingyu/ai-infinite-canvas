// 首页与 AI 会话共用三栏 Skill 面板，协调检索、接口分类和局部预览，确认后才交给入口写入。
import React from 'react'
import { IconSearch, IconX } from '@tabler/icons-react'
import { Button } from '@/components/AppButton'
import { Input } from '@/components/ui/input'
import type { SkillItem, SkillMode } from '@/api/skills'
import type { SelectedSkill } from './skillSelection'
import { useSkillCatalog } from './useSkillCatalog'
import { SkillPickerCategories } from './SkillPickerCategories'
import { SkillPickerResults } from './SkillPickerResults'
import { SkillPreview } from './SkillPreview'
import './skills.less'

type Props = {
  mode: SkillMode
  selected: readonly SelectedSkill[]
  disabled?: boolean
  onUse: (skill: SkillItem) => void
  onClose: () => void
}

// 搜索框沿用小圆角与聚焦外观，原生清空按钮靠右末端；清空后恢复分类，局部预览不改变聊天选择。
export function SkillPickerPanel({ mode, selected, onUse, onClose, disabled = false }: Props) {
  const [query, setQuery] = React.useState('')
  const [previewId, setPreviewId] = React.useState('')
  const catalog = useSkillCatalog({ mode, query, browse: true, categoryFallback: 'first' })
  const preview = catalog.items.find(item => item.id === previewId)
    ?? catalog.items.find(item => selected.some(skill => skill.key === item.key)) ?? catalog.items[0]

  // 分类点击结束搜索并重置局部预览；查询取消及旧响应隔离继续由目录 Hook 负责。
  const changeCategory = (value: string) => {
    setQuery('')
    setPreviewId('')
    catalog.setCategoryId(value)
  }

  return <section className="skill-picker-panel flex min-h-0 flex-1 flex-col gap-3 overflow-hidden p-3" aria-label="Skill 面板">
    <header className="flex shrink-0 items-center gap-1.5">
      <div className="group/search relative min-w-0 flex-1">
        <IconSearch size={14} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input type="search" value={query} maxLength={100} placeholder="搜索技能" aria-label="搜索技能"
          className="h-9 rounded-[10px] border-transparent bg-[#f7f8fa] pl-[34px] pr-3 text-[13px] group-focus-within/search:border-[#b7a0ff] group-focus-within/search:bg-background focus-visible:border-[#b7a0ff] focus-visible:ring-0 md:text-[13px]"
          onChange={event => { setQuery(event.target.value); setPreviewId('') }} />
      </div>
      <Button variant="ghost" size="icon-sm" aria-label="关闭 Skill 面板" className="shrink-0 text-[#606879]" onClick={onClose}><IconX size={15} aria-hidden /></Button>
    </header>
    <div className="skill-picker-body grid min-h-0 flex-1 grid-cols-[140px_minmax(0,1fr)_276px] gap-3 max-[680px]:grid-cols-1 max-[680px]:grid-rows-[48px_minmax(0,1fr)_minmax(0,1.3fr)]">
      <SkillPickerCategories categories={catalog.categories} value={query.trim() ? null : catalog.categoryId}
        loading={catalog.loading} error={catalog.error} onChange={changeCategory} />
      <SkillPickerResults items={catalog.items} previewId={preview?.id} loading={catalog.loading} error={catalog.error}
        hasMore={catalog.hasMore} onPreview={setPreviewId} onRetry={catalog.retry} onLoadMore={catalog.loadMore} />
      <SkillPreview skill={preview} loading={catalog.loading} disabled={disabled} onUse={onUse} />
    </div>
  </section>
}
