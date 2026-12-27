// 首页最近项目区域，展示新建画布入口、项目缩略图和加载骨架。
import type { ProjectPageItem } from '@/api/projects';
import { Button } from '@/components/ui/button';
import ProjectStudioLink from '@/page/components/ProjectStudioLink';
import { IconChevronRight, IconLoader2, IconPhoto, IconPlus } from '@tabler/icons-react';
import { Link } from 'react-router';

type RecentProjectsProps = {
  projects: ProjectPageItem[];
  loading: boolean;
  disabled: boolean;
  creating: boolean;
  onCreate: () => void;
};

const cardClassName = 'flex h-23 min-w-0 items-center gap-3 rounded-[14px] border border-slate-200 bg-card p-3 text-left transition-[border-color,box-shadow,translate] duration-200 hover:-translate-y-px hover:border-slate-300 hover:shadow-[0_2px_8px_rgb(15_23_42/0.08),0_1px_2px_rgb(15_23_42/0.04)] focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none motion-reduce:transition-none motion-reduce:hover:translate-y-0';

// 展示最近项目及缩略图、名称、日期骨架；会话提交时锁定整区，单独创建时只锁定新建卡片。
export function RecentProjects({ projects, loading, disabled, creating, onCreate }: RecentProjectsProps) {
  return (
    <section aria-labelledby="recent-projects-title" aria-busy={loading} className={disabled ? 'cursor-not-allowed' : undefined}>
      {/* inert 会让鼠标跳过目标，只锁定标题栏和卡片网格，让外层接收悬停并统一显示禁止光标。 */}
      <h2 id="recent-projects-title" className="mb-1.5 text-sm leading-5 font-medium" inert={disabled}>
        {!loading && projects.length > 0 ? (
          <Link to="/projects" aria-label="查看全部项目" className="inline-flex items-center gap-1.5 rounded-sm px-2 py-1 transition-colors duration-200 hover:text-violet-500 focus-visible:text-violet-500 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
            最近项目
            <IconChevronRight className="size-3.5" aria-hidden />
          </Link>
        ) : <span className="inline-block px-2 py-1">最近项目</span>}
      </h2>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4" inert={disabled}>
        <Button
          variant="outline"
          className={`${cardClassName} group w-full justify-start hover:bg-card hover:text-foreground`}
          onClick={onCreate}
          disabled={disabled || creating}
          aria-busy={creating || undefined}
        >
          <span className="flex h-16.5 w-26 shrink-0 items-center justify-center rounded-[10px] border border-dashed border-slate-300/70 bg-slate-50 [background-image:radial-gradient(circle,#cbd5e1_1px,transparent_1px)] [background-size:12px_12px]" aria-hidden="true">
            <span className="flex size-9 items-center justify-center rounded-xl bg-white shadow-sm">
              {creating ? (
                <IconLoader2 className="size-4.5 animate-spin text-foreground motion-reduce:animate-none" stroke={2} />
              ) : (
                <IconPlus className="size-4.5 text-foreground transition-colors duration-200 group-hover:text-violet-500 group-focus-visible:text-violet-500 motion-reduce:transition-none" stroke={2} />
              )}
            </span>
          </span>
          <span className="grid min-w-0 gap-1.5">
            <span className="truncate text-sm font-semibold">新建画布创作</span>
            <span className="truncate text-xs font-normal text-slate-400">从空白画布开始</span>
          </span>
        </Button>
        {loading ? (
          <>
            <span className="sr-only" role="status">正在加载最近项目</span>
            {[0, 1, 2].map((key) => (
              <div key={key} className="flex h-23 min-w-0 items-center gap-3 rounded-[14px] border border-slate-200 bg-card p-3" aria-hidden="true" data-home-project-skeleton>
                <div className="h-16.5 w-26 shrink-0 rounded-[10px] bg-muted motion-safe:animate-pulse" />
                <div className="grid min-w-0 flex-1 gap-1.5 motion-safe:animate-pulse">
                  <div className="h-5 w-3/4 rounded bg-muted" />
                  <div className="h-4 w-1/2 rounded bg-muted" />
                </div>
              </div>
            ))}
          </>
        ) : projects.map((project) => (
          <ProjectStudioLink key={project.id} project={project} className={`workspace-home__project ${cardClassName}`}>
            <span className="workspace-project-cover relative flex h-16.5 w-26 shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-muted text-muted-foreground">
              <IconPhoto size={24} aria-hidden />
              {(project.coverView?.thumbnailUrl || project.coverView?.url) && (
                <img
                  src={project.coverView?.thumbnailUrl || project.coverView?.url || ''}
                  alt=""
                  className="absolute inset-0 size-full object-cover"
                  loading="lazy"
                  onError={(event) => { event.currentTarget.hidden = true; }}
                />
              )}
            </span>
            <span className="grid min-w-0 gap-1.5">
              <strong className="truncate text-sm font-semibold" title={project.name}>
                {project.name || '未命名'}
              </strong>
              <span className="text-xs text-slate-400">
                {project.updatedAt && new Date(project.updatedAt)
                  .toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' })
                  .replace(/\//g, '-')}
              </span>
            </span>
          </ProjectStudioLink>
        ))}
      </div>
    </section>
  );
}
