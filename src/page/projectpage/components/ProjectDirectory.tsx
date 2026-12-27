// 统一无限画布和会话目录的卡片、列表列头、加载占位与分页布局。
import type { ComponentProps, ReactNode } from 'react'
import ListPaginationFooter from '@/page/components/ListPaginationFooter'
import ProjectListHeader from './ProjectListHeader'
import ProjectLoadingSkeleton from './ProjectLoadingSkeleton'

type Props = {
  viewMode: 'grid' | 'list'
  loading: boolean
  pagination: ComponentProps<typeof ListPaginationFooter>
  empty?: ReactNode
  children: ReactNode
}

// 新建入口和卡片由各页签传入，加载更多只在已有卡片末尾追加占位。
export default function ProjectDirectory({ viewMode, loading, pagination, empty, children }: Props) {
  const { loadingMore, hasItems } = pagination
  return <>
    {viewMode === 'list' && <ProjectListHeader />}
    <div className={viewMode === 'grid'
      ? 'tc-pm__grid tc-pm__grid--cards grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3'
      : 'tc-pm__grid tc-pm__grid--list grid grid-cols-1 gap-0'} aria-busy={loading}>
      {children}
      {(loading || loadingMore) && <ProjectLoadingSkeleton viewMode={viewMode} count={loadingMore ? 3 : viewMode === 'grid' ? 5 : 6} />}
    </div>
    {!loading && !loadingMore && (!hasItems && empty ? empty : <ListPaginationFooter {...pagination} />)}
  </>
}
