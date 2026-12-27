import {
  IconChevronRight,
} from "@tabler/icons-react";
import React from "react";
import { HomeChatComposer } from './HomeChatComposer';
import { HomeCreativeMaterials } from './HomeCreativeMaterials';
import { useHomeChatComposer } from './useHomeChatComposer';

import {
  getProjectPage,
  type ProjectPageItem,
} from "@/api/projects";
import { useCreateStudioProject } from "@/lib/projects/useCreateStudioProject";
import { useAuth } from "@/stores/authStore";
import { useUIStore } from "@/stores/uiStore";
import { RecentProjects } from './RecentProjects';
import ListPaginationFooter from '@/page/components/ListPaginationFooter';
import { HomeSkillListSkeleton } from './HomeSkillListSkeleton';
import { SkillCategories } from '@/page/components/skills/SkillElements';
import { SkillList } from '@/page/components/skills/SkillList';
import { useSkillCatalog } from '@/page/components/skills/useSkillCatalog';
import type { SkillItem } from '@/api/skills';
import { useLocation, useNavigate } from "react-router";

// 装配首页创作区、最近项目与 Skill 列表，协调选择交接，提交期间锁定项目和卡片使用入口。
export default function WorkspaceHomePage() {
  const chat = useHomeChatComposer();
  const composerRef = React.useRef<HTMLElement>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const consumedSkillEntry = React.useRef<string | null>(null);
  const userId = useAuth((state) => state.user?.id);
  const [projects, setProjects] = React.useState<ProjectPageItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const setActivePanel = useUIStore((state) => state.setActivePanel);
  const { creating, createProject } = useCreateStudioProject({
    beforeNavigate: () => setActivePanel(null),
    // 首页不在最近项目下方展示创建错误，仅记录诊断信息。
    onError: (cause) => console.error("首页创建项目失败", cause instanceof Error ? cause.message : cause),
  });

  // 首页卡片复用输入框的单选规则，成功选择后把输入框滚入视野。
  const useSkill = (skill: SkillItem) => {
    if (chat.locked || skill.disabled) return;
    chat.pickSkill(skill);
    composerRef.current?.scrollIntoView({
      behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      block: 'center',
    });
  };

  React.useEffect(() => {
    const skill = (location.state as { skillToUse?: SkillItem } | null)?.skillToUse;
    if (!skill || !chat.runtime || chat.locked || consumedSkillEntry.current === location.key) return;
    // 首页运行态就绪后才选择；同步标记防止 StrictMode 重放，再清除本次路由交接而保留其他 state。
    consumedSkillEntry.current = location.key;
    useSkill(skill);
    navigate({ pathname: location.pathname, search: location.search, hash: location.hash }, {
      replace: true,
      state: { ...location.state, skillToUse: undefined },
    });
  }, [chat.runtime, chat.locked, location, navigate, useSkill]);

  React.useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    // 延后到下一轮事件循环，StrictMode 的首次清理可在实际请求发出前撤销它。
    const timer = window.setTimeout(() => {
      getProjectPage({ size: 3 }, controller.signal)
        .then(({ items }) => {
          if (!controller.signal.aborted) setProjects(items);
        })
        .catch(() => {
          // 请求失败时清空结果，首页仅保留新建入口。
          if (!controller.signal.aborted) setProjects([]);
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [userId]);

  return (
    <div className="pt-6 lg:pt-10">
      <h1 className="sr-only">创作首页</h1>
      <div className="home-creative-stage @container/creative-stage relative mb-13">
        <HomeCreativeMaterials />
        <HomeChatComposer chat={chat} composerRef={composerRef} />
      </div>
      <RecentProjects
        projects={projects}
        loading={loading}
        disabled={chat.submitting}
        creating={creating}
        onCreate={createProject}
      />
      <HomeSkillSection
        selected={chat.runtime?.selectedSkills}
        disabled={chat.locked}
        onSelect={chat.submitting ? undefined : useSkill}
      />
    </div>
  );
}

type HomeSkillSectionProps = Pick<React.ComponentProps<typeof SkillList>, 'selected' | 'disabled' | 'onSelect'>;

// 首页独立加载 Skill 分类和列表。无条目时加载失败隐藏整区，续页失败保留已有卡片和重试入口。
function HomeSkillSection({ selected, disabled, onSelect }: HomeSkillSectionProps) {
  const skills = useSkillCatalog({ browse: true });
  const hasItems = skills.items.length > 0;
  if (skills.error && !hasItems) return null;

  return (
    <section className="mt-11" aria-labelledby="home-skills-title" aria-busy={skills.loading}>
      <h2 id="home-skills-title" className="text-sm leading-5 font-medium">
        <span className="inline-flex cursor-default items-center gap-1.5 rounded-sm px-2 py-1 transition-colors duration-200 hover:text-violet-500 motion-reduce:transition-none">
          Skill
          <IconChevronRight className="size-3.5" aria-hidden />
        </span>
      </h2>
      {!!skills.categories.length && <SkillCategories categories={skills.categories} value={skills.categoryId} onChange={skills.setCategoryId} variant="skill-categories-line" />}
      {/* 分类栏底部已有 6px 留白，配合此处 16px 外边距，让底线到卡片的实际距离保持 22px。 */}
      <div className="mt-4">
        <SkillList items={skills.items} variant="home" selected={selected} disabled={disabled} onSelect={onSelect} />
        {skills.loading && <HomeSkillListSkeleton append={hasItems} />}
      </div>
      {!skills.loading && !hasItems && <p className="py-12 text-center text-sm text-muted-foreground">暂无 Skill</p>}
      {hasItems && !skills.loading && <ListPaginationFooter hasMore={skills.hasMore || skills.error} hasItems loadingMore={false} error={skills.error ? '加载更多 Skill 失败，请重试' : undefined} onLoadMore={skills.error ? skills.retry : skills.loadMore} />}
    </section>
  );
}
