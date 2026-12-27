// Skill 面板的可滚动结果列表，负责局部预览、键盘浏览及分页反馈，不写入会话。
import type React from 'react'
import { cn } from 'cn'
import { Button } from '@/components/AppButton'
import type { SkillItem } from '@/api/skills'

type Props = {
  items: SkillItem[]
  previewId?: string
  loading: boolean
  error: boolean
  hasMore: boolean
  onPreview: (id: string) => void
  onRetry: () => void
  onLoadMore: () => void
}

// 鼠标移入、聚焦和点击均只切换预览，禁用 Skill 也可查看。
export function SkillPickerResults({ items, previewId, loading, error, hasMore, onPreview, onRetry, onLoadMore }: Props) {
  // 上下键及首尾键移动到真实条目；不拦截分页按钮，也不触发聊天发送。
  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!(event.target instanceof HTMLElement) || !event.target.matches('.skill-picker-item')) return
    const rows = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('.skill-picker-item'))
    const index = rows.indexOf(event.target as HTMLButtonElement)
    const next = event.key === 'ArrowDown' ? Math.min(index + 1, rows.length - 1)
      : event.key === 'ArrowUp' ? Math.max(index - 1, 0) : event.key === 'Home' ? 0 : event.key === 'End' ? rows.length - 1 : -1
    if (next < 0) return
    event.preventDefault()
    rows[next].focus()
  }

  return <div className="skill-picker-list min-h-0 min-w-0 overflow-y-auto overscroll-contain [scrollbar-width:thin]" aria-label="Skill 列表" aria-busy={loading}
    onKeyDown={handleKeyDown} onScroll={event => {
      if (!error && event.currentTarget.scrollHeight - event.currentTarget.scrollTop - event.currentTarget.clientHeight < 24) onLoadMore()
    }}>
    {items.map(skill => <button type="button" key={skill.id} aria-label={'预览 ' + skill.name} aria-pressed={previewId === skill.id}
      title={skill.disabled ? '当前模式不可用' : skill.name} onFocus={() => onPreview(skill.id)} onClick={() => onPreview(skill.id)}
      onMouseEnter={() => onPreview(skill.id)}
      className={cn('skill-picker-item mb-1 grid w-full gap-1 rounded-[10px] px-2.5 py-2.5 text-left outline-none hover:bg-[#f6f8fb] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary',
        previewId === skill.id && 'bg-[#efe9ff] hover:bg-[#efe9ff]', skill.disabled && 'opacity-50')}>
      <strong className={cn('truncate text-[13px] font-semibold text-[#30333b]', previewId === skill.id && 'text-[#7851ed]')}>{skill.name}</strong>
      <span className="truncate text-xs leading-[18px] text-[#606879]" title={skill.description}>{skill.description}</span>
    </button>)}
    {loading && !items.length && <div role="status"><span className="sr-only">正在加载 Skill…</span>
      <div aria-hidden className="motion-safe:animate-pulse">{[0, 1, 2, 3, 4, 5].map(index => <div key={index} className="grid gap-2 px-2.5 py-3"><span className="h-4 w-2/5 rounded bg-muted/60" /><span className="h-3 w-4/5 rounded bg-muted/60" /></div>)}</div>
    </div>}
    {error && <div role="alert" className="py-3 text-center text-xs text-destructive"><p>{items.length ? '加载更多 Skill 失败' : 'Skill 加载失败'}</p><Button variant="ghost" size="sm" onClick={onRetry}>重试</Button></div>}
    {!loading && !error && !items.length && <p role="status" className="py-6 text-center text-xs text-muted-foreground">没有找到相关技能</p>}
    {!!items.length && !error && (loading ? <p role="status" className="py-3 text-center text-xs text-muted-foreground">正在加载 Skill…</p>
      : hasMore && <div className="py-2 text-center"><Button variant="ghost" size="sm" onClick={onLoadMore}>加载更多</Button></div>)}
  </div>
}
