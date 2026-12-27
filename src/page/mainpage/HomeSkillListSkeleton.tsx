// 首页 Skill 列表加载占位，保持封面比例、信息行及响应式网格与真实卡片一致。
import { cn } from 'cn';

// 首屏和分类切换展示 12 张骨架，续页保留已有卡片并在下方展示 6 张占位。
export function HomeSkillListSkeleton({ append = false }: { append?: boolean }) {
  return (
    <div role="status" aria-label="正在加载 Skill" className={cn(
      'grid grid-cols-[repeat(auto-fill,minmax(min(220px,100%),1fr))] gap-x-[18px] gap-y-[22px]',
      append && 'mt-[22px]',
    )}>
      {Array.from({ length: append ? 6 : 12 }, (_, index) => (
        <div key={index} aria-hidden="true" data-home-skill-skeleton className="min-w-0 motion-safe:animate-pulse">
          <div className="aspect-4/3 w-full rounded-xl bg-muted" />
          <div className="mt-2.5 grid gap-1.5">
            <div className="h-5 w-2/5 rounded bg-muted" />
            <div className="h-4.5 w-full rounded bg-muted" />
            <div className="h-4 w-1/2 rounded bg-muted" />
          </div>
        </div>
      ))}
    </div>
  );
}
