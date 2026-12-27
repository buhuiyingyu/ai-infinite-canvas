// 为全部项目的无限画布、Image 和 Reel 目录提供网格／列表加载占位。

// 骨架直接占用父级网格位置，保留新建入口及已加载项目；仅展示封面、名称、日期占位。
export default function ProjectLoadingSkeleton({ viewMode, count }: { viewMode: 'grid' | 'list'; count: number }) {
  return <div role="status" aria-label="正在加载项目" className="contents">
    {Array.from({ length: count }, (_, index) => viewMode === 'grid'
      ? <div key={index} data-project-skeleton aria-hidden="true" className="overflow-hidden rounded-[14px] border border-[#e9eaf0] bg-white motion-safe:animate-pulse">
        <div className="aspect-video bg-muted" />
        <div className="grid min-h-20 content-center gap-2 px-4 py-3">
          <div className="h-5 w-2/3 rounded bg-muted" />
          <div className="flex gap-2"><div className="h-4 w-18 rounded bg-muted" /><div className="h-4 w-24 rounded bg-muted" /></div>
        </div>
      </div>
      : <div key={index} data-project-skeleton aria-hidden="true" className="flex min-h-18 items-center gap-3 border-b border-[#f0f1f5] px-2 py-3 motion-safe:animate-pulse">
        <div className="size-11 shrink-0 rounded-[11px] bg-muted" />
        <div className="tc-pm__card-row flex min-w-0 flex-1 items-center justify-between gap-3">
          <div className="h-4 w-2/5 rounded bg-muted" />
          <div className="tc-pm__details"><div className="h-3 w-24 rounded bg-muted" /></div>
        </div>
        <div className="size-4 shrink-0 rounded bg-muted" />
      </div>)}
  </div>
}
