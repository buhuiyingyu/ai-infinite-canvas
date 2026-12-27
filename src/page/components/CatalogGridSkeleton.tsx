// 为我的空间及画布的 Entity、创作档案列表提供匹配入口网格与卡片比例的加载占位。
import { cn } from 'cn'

// 骨架与对应列表保持相同的列数和间距，避免加载完成后卡片错位；减少动态效果时保持静止。
export default function CatalogGridSkeleton({ kind, count = 6, className, surface = 'canvas' }: {
  kind: 'archive' | 'character' | 'landscape'
  count?: number
  className?: string
  surface?: 'canvas' | 'page'
}) {
  return <div role="status" aria-label={kind === 'archive' ? '正在加载创作档案' : '正在加载 Entity 主体'}
    className={cn('grid', surface === 'page'
      ? kind === 'archive' ? 'grid-cols-2 gap-x-5 gap-y-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6' : `entity-grid w-full ${kind === 'character' ? 'entity-grid-character' : 'entity-grid-landscape'}`
      : ['gap-3', kind === 'archive' ? 'grid-cols-3' : kind === 'character' ? 'grid-cols-2 @min-[384px]:grid-cols-3' : 'grid-cols-2'], className)}>
    {Array.from({ length: count }, (_, index) => <div key={index} aria-hidden="true" data-catalog-skeleton
      className={cn('min-w-0 overflow-hidden motion-safe:animate-pulse', surface === 'page' && kind !== 'archive' ? 'rounded-none' : surface === 'canvas' && kind === 'archive' ? 'rounded-[10px]' : 'rounded-xl')}>
      <div className={cn('bg-muted', surface === 'page' && 'rounded-xl', kind === 'archive' ? 'aspect-[3/4]' : kind === 'character' ? 'aspect-[9/16]' : 'aspect-video')} />
      {kind !== 'archive' && <div className={cn('grid bg-white', surface === 'page' ? 'mt-2 gap-1' : 'gap-2 p-2')}>
        <div className={cn('w-2/3 rounded bg-muted', surface === 'page' ? 'h-5' : 'h-3')} />
        <div className={cn('w-full rounded bg-muted', surface === 'page' ? 'h-4' : 'h-3')} />
      </div>}
    </div>)}
  </div>
}
