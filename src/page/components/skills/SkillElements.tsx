// Skills 的封面、可移除胶囊、分类和请求反馈，供各业务入口复用。
import React from 'react'
import { cn } from 'cn'
import { IconStar, IconX } from '@tabler/icons-react'
import { Button } from '@/components/AppButton'
import { buttonVariants } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { SkillCategory, SkillItem } from '@/api/skills'
import { skillModeLabels, type SelectedSkill } from './skillSelection'
import './skills.less'

// 展示首张真实封面；图片可回退到原图 HTTP 地址，视频缺缩略图时显示占位。
export function SkillCover({ skill, className = '' }: { skill: SelectedSkill; className?: string }) {
  const cover = skill.covers?.[0]
  const url = cover?.thumbnail_http_url ?? (cover?.type === 'image' ? cover.http_url : null)
  const [failedUrl, setFailedUrl] = React.useState<string | null>(null)
  return <span className={cn('skill-cover relative grid size-full place-items-center overflow-hidden rounded-[inherit] bg-muted', className)}>
    {url && failedUrl !== url ? <img className="block size-full object-cover" src={url} alt="" loading="lazy" draggable={false} onError={() => setFailedUrl(url)} /> : <span className="skill-cover-placeholder grid justify-items-center gap-2.5 p-3 text-center text-xs text-primary"><IconStar className="size-8" aria-hidden /><span>{skill.name}</span></span>}
  </span>
}

// 胶囊展示选择快照，移除只作用于调用入口，不触发额外请求。
export function SkillChips({ skills, onRemove, disabled = false }: { skills: readonly SelectedSkill[]; onRemove?: (skill: SelectedSkill) => void; disabled?: boolean }) {
  return <div className="skill-chips flex min-w-0 flex-wrap gap-1.5">{skills.map(skill => <Badge variant="secondary" className="skill-chip h-auto max-w-full gap-1.5" key={skill.key || skill.id} title={skill.name}>
    <span className="min-w-0 truncate">/ {skill.name}</span>{onRemove && <button type="button" className={buttonVariants({ variant: 'ghost', size: 'icon-xs' })} aria-label={`移除 Skill ${skill.name}`} disabled={disabled} onClick={() => onRemove(skill)}><IconX aria-hidden size={12} /></button>}
  </Badge>)}</div>
}

// 仅展示服务端返回的分类；首页按参考站使用 13.5px 字号与 22px 间距，库页和面板保留各自外观。
export function SkillCategories({ categories, value, onChange, variant = '', showAvailability = false }: { categories: SkillCategory[]; value: string; onChange: (value: string) => void; variant?: string; showAvailability?: boolean }) {
  // 首页标题下方留出 6px，按钮按文字自然宽度排列；滚动容器保留底部空间，选中线与通栏底线重合。
  if (variant === 'skill-categories-line') return <Tabs value={value} onValueChange={next => { if (next !== null) onChange(String(next)) }} className="skill-categories relative mt-1.5 min-w-0 max-w-full gap-0 before:absolute before:inset-x-0 before:bottom-1.5 before:h-px before:bg-[#e4e8ee]">
    <div className="flex overflow-x-auto pb-1.5"><TabsList variant="line" className="h-auto gap-[22px] px-1 py-0" aria-label="Skill 分类">{categories.map(category =>
      <TabsTrigger key={category.value} value={category.value} className="h-auto flex-none rounded-none border-0 px-0 pt-0.5 pb-2 text-[13.5px] leading-[normal] font-normal text-[#4a5160] hover:text-[#1a1d23] active:text-[#1a1d23] data-active:font-semibold data-active:text-[#1a1d23] data-active:after:bg-[#1a1d23] data-[orientation=horizontal]:after:bottom-0 data-[orientation=horizontal]:after:h-0.5">{category.label}</TabsTrigger>
    )}</TabsList></div>
  </Tabs>
  // 其他入口保留逐项按钮，维持重复点击当前分类及原有键盘导航行为。
  // 面板文字使用单倍行高配合按钮 flex 居中，保留按钮尺寸、文字颜色及不可用分类的透明度。
  const panel = variant === 'skill-categories-panel'
  return <nav className={`skill-categories ${panel ? 'mt-0 rounded-md bg-muted' : 'mt-4'} flex ${variant === 'skill-categories-browse' ? 'gap-4' : 'gap-1.5'} overflow-x-auto p-0.5 ${variant}`} aria-label="Skill 分类">{categories.map(category => {
    const selected = value === category.value
    const browse = variant === 'skill-categories-browse'
    const unavailable = showAvailability && category.disabled
    const reason = unavailable ? '当前模式下无可用 Skill' : undefined
    return <button type="button" className={cn(buttonVariants({ variant: browse ? 'ghost' : selected ? 'secondary' : 'ghost', size: 'sm', className: 'data-disabled:cursor-pointer data-disabled:opacity-50' }), panel && 'rounded-sm leading-none', panel && selected && 'bg-background shadow-sm hover:bg-background', browse && 'h-8 shrink-0 rounded-full px-3.5', browse && (selected ? 'bg-foreground text-background hover:bg-foreground/90 hover:text-background' : 'bg-muted text-muted-foreground hover:bg-muted/80 hover:text-foreground'))} key={category.value} data-disabled={unavailable || undefined} title={reason} aria-description={reason} aria-pressed={selected} onClick={() => onChange(category.value)}>{category.label}</button>
  })}</nav>
}

// 展示加载、空、错误和分页反馈；仅调用入口回调，不额外改变事件传播或请求状态。
export function SkillResultsState({ loading, error, empty, hasMore, retry, loadMore }: { loading: boolean; error: boolean; empty: boolean; hasMore?: boolean; retry: () => void; loadMore?: () => void }) {
  return <div className="skill-results-state text-center text-sm text-muted-foreground empty:hidden">
    {error ? <div className="px-2 py-6" role="alert"><p>Skill 加载失败，请重试</p><Button className="m-2" variant="outline" size="sm" onClick={retry}>重试</Button></div>
      : loading ? <p className="px-2 py-6" role="status">正在加载 Skill…</p>
        : empty ? <p className="px-2 py-6" role="status">没有找到相关 Skill</p> : null}
    {hasMore && !error && <Button className="m-2" variant="ghost" size="sm" disabled={loading} onClick={loadMore}>加载更多</Button>}
  </div>
}

// 按接口顺序展示全部媒体类型，复用模式名称，不根据封面推断或筛掉音频、文本、Agent。
export function skillMediaLabel(skill: SkillItem): string {
  return skill.mediaTypes.map(type => skillModeLabels[type]).join(' / ')
}
