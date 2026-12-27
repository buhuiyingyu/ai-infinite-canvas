// Skill 库按服务端分类浏览和搜索，复用首页卡片并将选中的 Skill 交给首页输入框。
import React from 'react'
import { useNavigate } from 'react-router'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { collectSkill, type SkillItem } from '@/api/skills'
import { SkillList } from '@/page/components/skills/SkillList'
import { SkillCategories } from '@/page/components/skills/SkillElements'
import { useSkillCatalog } from '@/page/components/skills/useSkillCatalog'
import ListPaginationFooter, { ListLoadingStatus } from '@/page/components/ListPaginationFooter'
import { toast } from '@/components/toast'
import { SkillLibrarySearch } from './SkillLibrarySearch'
import { SkillDetailDialog } from './SkillDetailDialog'

// 一级页签使用参考稿的紫色选中线，仅限定库页，不改变全局主题色。
const rangeTabClassName = 'h-full flex-none rounded-none border-0 px-0 pt-0 pb-3 text-[15px] font-normal data-active:font-semibold data-active:after:bg-[#7b5bff] data-[orientation=horizontal]:after:bottom-[-1px]'

// 协调目录、详情和卡片共用的收藏回执，操作失败通过公共 toast 提示；使用完整条目跳转首页。
export default function SkillLibraryPage() {
  const navigate = useNavigate()
  const [query, setQuery] = React.useState('')
  const catalog = useSkillCatalog({ query, browse: true })
  const [selectedSkill, setSelectedSkill] = React.useState<SkillItem | null>(null)
  const [collections, setCollections] = React.useState<Record<string, boolean>>({})
  const [collectingId, setCollectingId] = React.useState<string | null>(null)
  const collectionRequest = React.useRef<AbortController | null>(null)
  const detailTrigger = React.useRef<HTMLElement | null>(null)
  React.useEffect(() => () => { collectionRequest.current?.abort() }, [])

  // 页面内仅覆盖已收到成功回执的收藏状态；重载后仍以服务端列表 collect 为准。
  const withCollection = (skill: SkillItem): SkillItem => skill.id in collections ? { ...skill, collect: collections[skill.id] } : skill
  const detailSkill = selectedSkill ? withCollection(selectedSkill) : null

  // 记住实际触发按钮，关闭时由基础弹窗恢复焦点；打开详情不改变分类、搜索或路由。
  const openDetail = (skill: SkillItem, trigger: HTMLButtonElement) => {
    detailTrigger.current = trigger
    setSelectedSkill(skill)
  }

  // 卡片与详情共用串行请求，记录当前条目以仅显示其加载状态；成功按回执 ID 更新，失败 toast 提示。
  const toggleCollection = async (skill: SkillItem) => {
    if (collectionRequest.current) return
    const controller = new AbortController()
    collectionRequest.current = controller
    setCollectingId(skill.id)
    try {
      const result = await collectSkill(skill.id, skill.collect ? 'uncollect' : 'collect', controller.signal)
      if (!controller.signal.aborted) setCollections(current => ({ ...current, [result.skillId]: result.collected }))
    } catch {
      if (!controller.signal.aborted) toast('收藏操作失败，请重试', 'error')
    } finally {
      if (collectionRequest.current === controller) collectionRequest.current = null
      if (!controller.signal.aborted) setCollectingId(null)
    }
  }
  // 禁用项沿用服务端状态；路由 state 仅用于首页的一次性选择交接。
  const useSkill = (skill: SkillItem) => {
    if (!skill.disabled) navigate('/', { state: { skillToUse: skill } })
  }
  return <main className="skill-library mx-auto w-full max-w-[1200px] min-w-0 pt-6 pb-16 lg:pt-10">
    <header className="skill-library-head flex flex-wrap items-end justify-between gap-4 pb-6"><div><h1 className="text-2xl font-semibold">Skill 库</h1><p className="mt-1.5 text-sm text-muted-foreground">选一个 Skill，上传素材就能按成熟套路出图、出视频</p></div><SkillLibrarySearch value={query} onChange={setQuery} /></header>
    <Tabs defaultValue="all" className="w-full min-w-0 flex-col gap-0">
      <div className="w-full border-b border-border">
        <TabsList variant="line" className="h-11 gap-7 p-0" aria-label="Skill 范围">
          <TabsTrigger value="all" className={rangeTabClassName}>全部 Skill</TabsTrigger>
          <TabsTrigger value="favorites" className={rangeTabClassName}>我的收藏</TabsTrigger>
        </TabsList>
      </div>
      <TabsContent value="all" className="min-w-0">
        {!query.trim() && !!catalog.categories.length && <SkillCategories categories={catalog.categories} value={catalog.categoryId} onChange={catalog.setCategoryId} variant="skill-categories-browse" />}
        <div className="mt-6" aria-busy={catalog.loading}><SkillList items={catalog.items.map(withCollection)} variant="home" onSelect={useSkill} onOpen={openDetail} onCollect={toggleCollection} collectingId={collectingId} /></div>
        {catalog.loading && !catalog.items.length && <ListLoadingStatus />}
        {catalog.error && !catalog.items.length && <div className="py-12 text-center text-sm text-destructive" role="alert">Skill 加载失败</div>}
        {!catalog.loading && !catalog.error && !catalog.items.length && <p className="py-12 text-center text-sm text-muted-foreground">暂无 Skill</p>}
        {!!catalog.items.length && <ListPaginationFooter hasMore={catalog.hasMore || catalog.error} hasItems loadingMore={catalog.loading} error={catalog.error ? '加载更多 Skill 失败，请重试' : undefined} onLoadMore={catalog.error ? catalog.retry : catalog.loadMore} />}
      </TabsContent>
      <TabsContent value="favorites" className="min-w-0">
        {/* 收藏列表查询协议尚未明确；不以当前目录分页结果伪造完整收藏列表。 */}
        <p className="py-12 text-center text-sm text-muted-foreground">暂无收藏</p>
      </TabsContent>
    </Tabs>
    {detailSkill && <SkillDetailDialog key={detailSkill.id} skill={detailSkill} onClose={() => setSelectedSkill(null)} onUse={useSkill}
      onCollect={toggleCollection} collecting={collectingId !== null} returnFocus={detailTrigger} />}
  </main>
}
