// 文件职责：按卡片或列表布局展示单个项目，并将操作交还项目页面。
import { Card } from '@/components/ui/card'
import { Button as ActionIcon } from '@/components/AppButton'
import {
  DropdownMenuTrigger as UiDropdownMenuTrigger,
  DropdownMenuItem as UiDropdownMenuItem,
  DropdownMenuContent as UiDropdownMenuContent,
  DropdownMenu as UiDropdownMenu,
} from '@/components/ui/dropdown-menu'
import type { ProjectPageItem } from '@/api/projects'
import { IconDots, IconEdit, IconPhoto, IconTrash } from '@tabler/icons-react'
import { cn } from 'cn'
import React from 'react'
import ProjectStudioLink from '@/page/components/ProjectStudioLink'

type ProjectCardProps = {
  project: ProjectPageItem
  viewMode: 'grid' | 'list'
  focused: boolean
  onRename: () => void
  onDelete: () => void
}

// 按卡片或列表布局展示项目，列表缺省封面使用 Design 标识；进入画布时携带列表版本。
export default function ProjectCard({
  project,
  viewMode,
  focused,
  onRename,
  onDelete,
}: ProjectCardProps) {
  const cover = project.coverView?.thumbnailUrl || project.coverView?.url
  // 列表行不使用 Card 的默认环形边框，保留同一套项目内容与操作。
  const Container = viewMode === 'grid' ? Card : 'div'

  return (
    <Container
      className={cn('tc-pm__card relative overflow-hidden shadow-none', viewMode === 'list'
        ? 'flex min-h-16 flex-row items-center gap-3 rounded-lg bg-muted/50 p-2 hover:bg-muted/80'
        : 'gap-0 p-0', focused && 'is-focused', viewMode === 'grid' && (focused ? 'ring-2 ring-ring' : 'ring-1 ring-foreground/10'), viewMode === 'list' && focused && 'bg-muted/80')}
    >
      <div className={cn('tc-pm__cover relative flex items-center justify-center overflow-hidden text-muted-foreground', viewMode === 'grid' ? 'aspect-video w-full bg-muted' : 'size-11 shrink-0 rounded-xl bg-foreground/10')}>
        {viewMode === 'list' ? <span className="text-base leading-none" aria-hidden>∞</span> : <IconPhoto size={28} aria-hidden />}
        {cover && <img src={cover} alt="" className="absolute inset-0 size-full object-cover" loading="lazy" onError={(event) => { event.currentTarget.hidden = true }} />}
      </div>
      <div className={viewMode === 'grid' ? 'tc-pm__card-row grid min-h-16 content-center p-3 pr-12' : 'tc-pm__card-row flex min-w-0 flex-1 items-center pr-10 sm:pr-12'}>
        <div className={cn('tc-pm__card-left', viewMode === 'list' && 'w-full')}>
          <div className={viewMode === 'grid' ? 'tc-pm__card-meta grid gap-1' : 'tc-pm__card-meta flex min-w-0 flex-col gap-0 sm:flex-row sm:items-center sm:gap-3'}>
            <ProjectStudioLink
              project={project}
              className={cn('tc-pm__project-link truncate text-sm font-semibold leading-5 text-foreground', viewMode === 'list' && 'min-w-0 sm:flex-1')}
              aria-label={`进入项目 ${project.name}`}
            >{project.name}</ProjectStudioLink>
            <div className="tc-pm__details shrink-0 text-xs leading-4 text-muted-foreground">
              <span className="tc-pm__badge">∞ 无限画布</span>
              <span>{new Date(project.updatedAt).toLocaleString('zh-CN', {
                year: 'numeric', month: '2-digit', day: '2-digit',
                ...(viewMode === 'list' ? { hour: '2-digit', minute: '2-digit', hour12: false } : {}),
              }).replace(/\//g, '-')}</span>
            </div>
          </div>
        </div>
        <div className={cn('tc-pm__card-menu-area', viewMode === 'list' && 'is-list')}>
          <UiDropdownMenu>
            <UiDropdownMenuTrigger render={<ActionIcon variant="ghost" aria-label="项目菜单" onClick={(event) => event.stopPropagation()} size="icon" className="tc-pm__card-menu bg-transparent shadow-none"><IconDots size={16} /></ActionIcon>} />
            <UiDropdownMenuContent align="end" className="tc-pm__menu w-max min-w-0" onClick={(event: React.MouseEvent<HTMLDivElement>) => event.stopPropagation()}>
              <UiDropdownMenuItem onClick={onRename}><IconEdit size={14} />重命名</UiDropdownMenuItem>
              <UiDropdownMenuItem variant="destructive" onClick={onDelete}><IconTrash size={14} />删除</UiDropdownMenuItem>
            </UiDropdownMenuContent>
          </UiDropdownMenu>
        </div>
      </div>
    </Container>
  )
}
