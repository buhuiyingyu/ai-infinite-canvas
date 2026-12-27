// 首页、Skill 库和画布共用 Skill 条目展示；只读与选择行为由入口指定。
import { IconPlayerPlay, IconUser } from '@tabler/icons-react'
import { cn } from 'cn'
import type { SkillItem } from '@/api/skills'
import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { SkillCover, skillMediaLabel } from './SkillElements'
import { SkillCollectButton } from './SkillCollectButton'
import { skillDisabledReason, type SelectedSkill } from './skillSelection'

type Props = { items: SkillItem[]; variant: 'home' | 'library' | 'picker'; selected?: SelectedSkill[]; disabled?: boolean; onSelect?: (skill: SkillItem) => void; onOpen?: (skill: SkillItem, trigger: HTMLButtonElement) => void; onCollect?: (skill: SkillItem) => void; collectingId?: string | null; onPreview?: (id: string) => void }

// 首页自动分列并在标题、简介和统计之间各留 6px，库页保留原间距与断点；共用 4:3 封面，选择面板只读时不能修改选择。
// 卡片统计不展示收藏数，选择条目不重复展示描述下方的禁用原因；禁用与预览行为保持独立。
export function SkillList({ items, variant, selected = [], disabled = false, onSelect, onOpen, onCollect, collectingId, onPreview }: Props) {
  if (variant === 'picker') return <div className="skill-picker-items">{items.map(skill => {
    const picked = selected.some(item => item.id === skill.id)
    const unavailable = skill.disabled || disabled
    const reason = skill.disabled ? skillDisabledReason() : undefined
    // 只读条目承担预览操作，不使用原生禁用，以保留 Tab 聚焦和 Enter／Space 预览。
    return <button type="button" key={skill.id} className={buttonVariants({ variant: picked ? 'secondary' : 'ghost', className: 'skill-picker-item h-auto w-full items-start justify-start gap-3 whitespace-normal px-3 py-2.5 text-left' })}
      aria-label={disabled ? `预览 ${skill.name}` : undefined} aria-description={disabled ? '输入框不可编辑，仅可预览 Skill' : undefined}
      aria-pressed={disabled ? undefined : picked} aria-disabled={skill.disabled && !disabled} disabled={skill.disabled && !disabled} title={reason}
      onMouseEnter={() => onPreview?.(skill.id)} onFocus={() => onPreview?.(skill.id)} onClick={() => { onPreview?.(skill.id); if (!unavailable) onSelect?.(skill) }}>
      <span className={`skill-radio mt-0.5 size-4 shrink-0 rounded-full ${picked ? 'border-4 border-primary' : 'border border-border'}`} /><span className="grid min-w-0 flex-1 gap-1"><strong className="text-sm">{skill.name}</strong><small className="truncate text-xs leading-relaxed font-normal text-muted-foreground" title={skill.description}>{skill.description}</small></span>
    </button>
  })}</div>
  const browse = variant === 'home' && Boolean(onOpen)
  // 首页简介与底部信息使用同一浅灰色，详情浏览和选择器沿用原配色。
  const secondaryTextClass = variant === 'home' && !browse ? 'text-[#9aa3b2]' : 'text-muted-foreground'
  // 沿用详情浏览分支区分库页；首页使用 auto-fill 保留空列，少量卡片也不拉伸铺满整行。
  const gridClassName = variant === 'home'
    ? browse ? 'grid-cols-1 gap-x-5 gap-y-7 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5' : 'grid-cols-[repeat(auto-fill,minmax(min(220px,100%),1fr))] gap-x-[18px] gap-y-[22px]'
    : 'grid-cols-[repeat(auto-fill,minmax(min(240px,100%),1fr))] gap-x-5 gap-y-7'
  return <div className={cn('skill-grid grid', gridClassName)}>{items.map(skill => {
    const picked = selected.some(item => item.id === skill.id)
    const mediaLabel = skillMediaLabel(skill)
    return <article className={`${variant === 'library' ? 'skill-card' : 'skill-readonly-card'} group min-w-0`} key={skill.id}>
    <div className={cn('relative flex flex-col', variant === 'home' ? browse ? 'gap-1' : 'gap-1.5' : 'gap-2')}>
      {variant === 'library' ? <button type="button" className={cn(buttonVariants({ variant: 'ghost' }), 'skill-card-open h-auto min-w-0 flex-col items-stretch gap-3 whitespace-normal border-0 p-0 text-left hover:bg-transparent')} onClick={event => onOpen?.(skill, event.currentTarget)} aria-label={`查看 ${skill.name} 详情`}>
        <span className="skill-card-media relative block aspect-4/3 w-full overflow-hidden rounded-lg"><SkillCover skill={skill} />{mediaLabel && <Badge variant="secondary" className="skill-card-kind absolute top-2.5 right-2.5 h-auto min-h-5 max-w-[calc(100%-20px)] whitespace-normal">{mediaLabel}</Badge>}</span>
        <span className="skill-card-info grid min-w-0 gap-1 px-0.5"><strong className="truncate text-sm font-semibold">{skill.name}</strong><span className="skill-card-description line-clamp-2 text-xs leading-relaxed font-normal text-muted-foreground">{skill.description}</span></span>
      </button> : <div className="relative flex min-w-0 flex-col gap-2.5">
        {onOpen && <button type="button" className="skill-card-open absolute inset-0 z-10 cursor-pointer rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring" aria-label={`查看 ${skill.name} 详情`} onClick={event => onOpen(skill, event.currentTarget)} />}
        <span className="skill-card-media relative block aspect-4/3 w-full overflow-hidden rounded-xl"><SkillCover skill={skill} />
          {onOpen && mediaLabel && <Badge className="skill-card-kind pointer-events-none absolute top-2.5 left-2.5 z-20 h-auto min-h-5 max-w-[calc(100%-68px)] justify-start rounded-md border-0 bg-black/45 px-2 py-0.5 text-left text-xs leading-4 whitespace-normal text-white">{mediaLabel}</Badge>}
          {onCollect && <SkillCollectButton collected={skill.collect} loading={collectingId === skill.id} disabled={Boolean(collectingId)}
            label={`${skill.collect ? '取消收藏' : '收藏'} ${skill.name}`} className="skill-card-collect absolute top-2.5 right-2.5 z-20 border-0 shadow-sm"
            onClick={() => onCollect(skill)} />}
          {onSelect && <button type="button" className={cn(buttonVariants({ variant: picked ? 'secondary' : 'outline', size: 'sm' }), 'skill-card-use absolute right-2.5 bottom-2.5 z-20 border-0 shadow-sm')}
            aria-label={`${picked ? '已使用' : '使用'} Skill ${skill.name}`} aria-pressed={picked}
            disabled={disabled || skill.disabled || picked} title={skill.disabled ? skillDisabledReason() : undefined} onClick={() => onSelect(skill)}>
            {picked ? '已使用' : '使用'}
          </button>}
        </span>
        <span className={cn('skill-card-info grid min-w-0', browse ? 'gap-1' : 'gap-1.5')}><strong className="truncate text-sm font-semibold">{skill.name}</strong><span className={cn('skill-card-description text-xs leading-relaxed font-normal', secondaryTextClass, browse ? 'line-clamp-2 wrap-anywhere' : 'truncate')} title={skill.description}>{skill.description}</span></span>
      </div>}
      {!browse && skill.homeDisplay && <div className={cn('skill-card-meta flex items-center text-xs', secondaryTextClass, variant === 'home' ? 'gap-1.5 [&>span+span]:before:mr-1 [&>span+span]:before:content-["·"]' : 'gap-2.5')}><span className={cn('min-w-0 truncate', variant === 'library' && 'mr-auto')}>@{skill.homeDisplay.author.name}</span><span className="inline-flex shrink-0 items-center gap-1" title="使用次数">{variant === 'home' ? <IconUser aria-hidden size={12} className="text-muted-foreground" /> : <IconPlayerPlay aria-hidden size={12} />}{skill.homeDisplay.usageCount}</span></div>}
    </div>
  </article>})}</div>
}
