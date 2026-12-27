// 统一无限画布与 Reel/Image 的新建卡片外观，保留按钮创建和原生链接跳转语义。
import { IconLoader2, IconPlus } from '@tabler/icons-react'
import { Button, buttonVariants } from '@/components/ui/button'
import { cn } from 'cn'

type Props = {
  viewMode: 'grid' | 'list'
  href?: string
  label?: string
  busy?: boolean
  onCreate?: () => void
}

// 共用封面、图标和文案布局；列表悬停时虚线边框、文字和背景使用主题色，加载图标保留在封面内。
export default function ProjectCreateCard({ viewMode, href, label, busy = false, onCreate }: Props) {
  const grid = viewMode === 'grid'
  const Icon = busy ? IconLoader2 : IconPlus
  const className = grid
      ? 'tc-pm__create-card tc-pm__create-card--grid h-auto w-full flex-col items-stretch justify-start gap-0 overflow-hidden rounded-xl border-0 bg-card p-0 text-left text-card-foreground shadow-none ring-1 ring-foreground/10 hover:bg-card hover:text-card-foreground focus-visible:ring-2 focus-visible:ring-ring'
      : 'tc-pm__create-card min-h-16 w-full flex-row items-center justify-start gap-3 rounded-lg border border-dashed border-muted-foreground/40 bg-muted/50 p-2 text-left text-card-foreground shadow-none ring-0 hover:border-primary hover:bg-primary/5 hover:text-primary focus-visible:ring-2 focus-visible:ring-ring'
  const content = <>
    <span className={`flex flex-col items-center justify-center gap-2 text-muted-foreground ${grid ? 'aspect-video w-full bg-muted' : 'size-11 shrink-0 rounded-xl bg-foreground/10'}`}>
      <span className="tc-pm__create-icon"><Icon aria-hidden className={`${grid ? 'size-[25px]' : 'size-[18px]'} ${busy ? 'animate-spin' : ''}`} /></span>
    </span>
    <span className={`grid min-w-0 content-center text-left text-sm font-semibold leading-5 ${grid ? 'min-h-16 w-full p-3' : 'flex-1'}`}>
      <span>{busy ? '正在创建项目…' : '新建项目'}</span>
      {grid && <span className="tc-pm__create-description">{href ? '开始新的创作' : '创建一张空白画布'}</span>}
    </span>
  </>
  // 链接复用 Button 的样式合并顺序，移除默认内边距冲突，同时保留原生链接行为。
  return href
    ? <a href={href} target="_blank" rel="noopener noreferrer" aria-label={label ?? '创建新的项目'}
        className={cn(buttonVariants({ variant: 'ghost' }), className)}>{content}</a>
    : <Button variant="ghost" aria-label={label ?? '创建新的项目'} aria-busy={busy || undefined} disabled={busy}
        onClick={onCreate} className={className}>{content}</Button>
}
