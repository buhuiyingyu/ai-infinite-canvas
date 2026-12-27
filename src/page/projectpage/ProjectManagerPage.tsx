// 协调全部项目页的路由、独立搜索词、项目写操作和三类目录。
import DeleteConfirmDialog from "@/page/components/DeleteConfirmDialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import React from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router";
import { getProjectPage } from "@/api/projects";
import { resolveErrorMessage } from "@/lib/projects/projectError";
import { toast } from "@/components/toast";
import { useCreateStudioProject } from "@/lib/projects/useCreateStudioProject";
import { useProjectMutations } from "@/lib/projects/useProjectMutations";
import { useAuth } from "@/stores/authStore";
import { useUIStore } from "@/stores/uiStore";
import ProjectCard from "./components/ProjectCard";
import AgentConversationPanel from "./components/AgentConversationPanel";
import ProjectCreateCard from "./components/ProjectCreateCard";
import ProjectDirectory from "./components/ProjectDirectory";
import ProjectDirectoryToolbar from "./components/ProjectDirectoryToolbar";
import ProjectRenameDialog from "./components/ProjectRenameDialog";
import { getProjectPageSize, useProjectDirectory } from "./useProjectDirectory";
import "./projectManager.less";

// 协调三类项目目录、新建、搜索及写操作；加载占位随网格／列表切换，已有项目与新建入口保持可用。
export default function ProjectManagerPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const auth = useAuth();
  const [query, setQuery] = React.useState("");
  const [agentQueries, setAgentQueries] = React.useState({ reel: "", image: "" });
  const [viewMode, setViewMode] = React.useState<"grid" | "list">("grid");
  const [activeTab, setActiveTab] = React.useState<"canvas" | "reel" | "image">("canvas");
  const searchName = query.trim();
  // 按游标区分首批和续页的请求条数，翻页时保留搜索条件。
  const readPage = React.useCallback((cursor?: string, signal?: AbortSignal) =>
    getProjectPage({
      size: getProjectPageSize(cursor),
      ...(cursor ? { cursor } : {}),
      ...(searchName ? { name: searchName } : {}),
    }, signal), [searchName]);
  const { items: projectEntryCards, setItems: setProjectEntryCards, replacePage, loading, pagination } =
    useProjectDirectory({
      kind: "project",
      userId: auth.user?.id,
      enabled: Boolean(auth.user) && activeTab === "canvas",
      keyword: searchName,
      readPage,
      itemId: (project) => project.id,
    });
  const [createError, setCreateError] = React.useState<string>("");
  const { creating, createProject } = useCreateStudioProject({
    onStart: () => setCreateError(""),
    onError: (error) => setCreateError(resolveErrorMessage(error, "创建项目失败，请重试")),
  });
  const [renameBusy, setRenameBusy] = React.useState(false);
  const [renameProjectId, setRenameProjectId] = React.useState<string | null>(
    null,
  );
  const [renameDraft, setRenameDraft] = React.useState("");
  const [deletingProject, setDeletingProject] = React.useState<{
    id: string;
    name: string;
  } | null>(null);
  const [deleteBusy, setDeleteBusy] = React.useState(false);
  const [focusedProjectId, setFocusedProjectId] = React.useState<string | null>(
    null,
  );
  const projectActions = useProjectMutations(replacePage, { size: getProjectPageSize(), name: searchName });

  React.useEffect(() => {
    if (!auth.user) return;
    const pid = searchParams.get("projectId");
    setFocusedProjectId(pid && pid.trim() ? pid.trim() : null);
  }, [auth.user?.id, location.search]);

  // 旧页码不对应服务端游标，进入页面时清理 URL 中的 page 并保留其他参数。
  React.useEffect(() => {
    if (!searchParams.has("page")) return;
    const next = new URLSearchParams(searchParams);
    next.delete("page");
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  // 打开表单时从当前卡片读取名称，取消或切换页签不提交改动。
  const startRename = (projectId: string, currentName: string) => {
    setRenameProjectId(projectId);
    setRenameDraft(currentName);
  };

  // 写操作优先使用最新列表中的项目版本，保留目标已离开当前列表时的原有参数。
  const projectTarget = (id: string) => projectEntryCards.find((project) => project.id === id) ?? { id };

  // 使用当前项目参数提交改名，成功后由共用写操作刷新项目列表。
  const commitRename = async () => {
    if (!renameProjectId) return;
    const nextName = renameDraft.trim();
    if (!nextName) return;
    if (renameBusy) return;
    setRenameBusy(true);
    try {
      await projectActions.rename(projectTarget(renameProjectId), nextName);
      setRenameProjectId(null);
      setRenameDraft("");
    } catch (error) {
      console.error("重命名失败", error);
      toast(resolveErrorMessage(error, "重命名失败，请稍后重试"), "error");
    } finally {
      setRenameBusy(false);
    }
  };

  // 确认后删除单个项目并清理其当前回执；请求期间阻止重复提交，失败保留弹窗。
  const confirmDelete = async () => {
    if (!deletingProject || deleteBusy) return;
    const { id: projectId } = deletingProject;
    setDeleteBusy(true);
    try {
      await projectActions.remove(projectTarget(projectId));
      const uiState = useUIStore.getState();
      if (uiState.currentProject?.id === projectId)
        uiState.setCurrentProject(null);
      setProjectEntryCards((prev) =>
        prev.filter((item) => item.id !== projectId),
      );
      const pidFromUrl = searchParams.get("projectId");
      if (pidFromUrl && pidFromUrl === projectId) {
        navigate("/projects");
      }
      setDeletingProject(null);
    } catch (error) {
      console.error("删除项目失败", error);
      toast(resolveErrorMessage(error, "删除项目失败，请稍后重试"), "error");
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="workspace-projects mx-auto w-full max-w-[1200px] min-w-0 pt-6 lg:pt-10">
      <header className="flex flex-col items-start gap-4 pb-4">
        <h1 className="text-2xl font-semibold">全部项目</h1>
      </header>
      {/* 共用 Tabs 的方向样式在此页未命中，显式纵向排列以免工具行挤到网格左侧。 */}
      <Tabs className="w-full flex-col gap-0" value={activeTab} onValueChange={(value) => setActiveTab(value as "canvas" | "reel" | "image")}>
        <div className="tc-pm__tabs mb-5 w-full border-b border-border">
          <TabsList variant="line" aria-label="项目类型">
            <TabsTrigger value="canvas" className="data-active:text-primary data-active:after:bg-primary">无限画布</TabsTrigger>
            <TabsTrigger value="image" className="data-active:text-primary data-active:after:bg-primary">Image</TabsTrigger>
            <TabsTrigger value="reel" className="data-active:text-primary data-active:after:bg-primary">Reel</TabsTrigger>
          </TabsList>
        </div>
        <ProjectDirectoryToolbar
          query={activeTab === "canvas" ? query : agentQueries[activeTab]}
          searchLabel={activeTab === "canvas" ? "搜索项目" : "搜索会话"}
          viewMode={viewMode}
          onViewChange={setViewMode}
          onQueryChange={(value) => {
            if (activeTab === "canvas") setQuery(value);
            else setAgentQueries((previous) => ({ ...previous, [activeTab]: value }));
          }}
        />

      <TabsContent value="reel">{activeTab === "reel" && <AgentConversationPanel agent="Reel" userId={auth.user?.id ?? ""} viewMode={viewMode} keyword={agentQueries.reel} />}</TabsContent>
      <TabsContent value="image">{activeTab === "image" && <AgentConversationPanel agent="Image" userId={auth.user?.id ?? ""} viewMode={viewMode} keyword={agentQueries.image} />}</TabsContent>
      <TabsContent value="canvas">

      <div className="tc-pm__main">
        <div className="tc-pm__content">
          {createError && <p className="mb-3 text-sm text-destructive" role="alert">{createError}</p>}

          <ProjectDirectory viewMode={viewMode} loading={loading} pagination={pagination}>
            <ProjectCreateCard viewMode={viewMode} onCreate={createProject} busy={creating} />
            {projectEntryCards.map((project) => (
              <ProjectCard
                key={project.id}
                project={project}
                viewMode={viewMode}
                focused={focusedProjectId === project.id}
                onRename={() => startRename(project.id, project.name)}
                onDelete={() =>
                  setDeletingProject({ id: project.id, name: project.name })
                }
              />
            ))}
          </ProjectDirectory>
        </div>

        <ProjectRenameDialog
          open={Boolean(renameProjectId)}
          draft={renameDraft}
          busy={renameBusy}
          onChange={setRenameDraft}
          onClose={() => setRenameProjectId(null)}
          onConfirm={commitRename}
        />

        <DeleteConfirmDialog
          open={Boolean(deletingProject)}
          busy={deleteBusy}
          title="删除项目"
          compact
          autoFocusCancel
          onClose={() => setDeletingProject(null)}
          onConfirm={confirmDelete}
        >
          确定删除「{deletingProject?.name}」吗？
        </DeleteConfirmDialog>
      </div>
      </TabsContent>
      </Tabs>
    </div>
  );
}
