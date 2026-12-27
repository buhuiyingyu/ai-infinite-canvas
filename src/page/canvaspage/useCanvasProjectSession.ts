// 按路由选择项目，恢复对应的画布和会话，并将加载状态与自动保存同步。
import React from "react";
import { useLocation, useNavigate } from 'react-router'
import type { FlowDto } from '@/lib/flows/flowTypes';
import { clearCanvasMaterialAudits } from '@/stores/canvasMaterialAuditStore';
import { getProjectChatDetail } from '@/api/projectChat';
import { notifications } from "@/components/ui/notifications";
import { useRFStore } from "@/stores/canvasStore";
import { toast } from "@/components/toast";
import { useUIStore } from "@/stores/uiStore";
import { useUIActions } from "@/storeHooks/useUIActions";
import { type ProjectDto } from "@/api/types";
import { getServerFlow } from "@/lib/flows/flowService";
import { useAuth } from "@/stores/authStore";
import { useCanvasChatSession } from "./chat/useCanvasChatSession";
import { resumeCanvasJobs } from "@/page/canvaspage/runner/canvasJobs";
import {
  normalizeProjectCanvasOwnerType,
  resolveStudioProjectSelection,
} from "@/page/projectpage/projectCanvasEntry";
import { buildStudioUrl } from "../../app/routes";
import { useCanvasModelCatalogStore } from "@/stores/canvasModelCatalogStore";
import { listAllProjectPages } from "@/lib/projects/projectService";
import { resolveErrorMessage } from "@/lib/projects/projectError";
import { useCanvasAutoSave } from './useCanvasAutoSave';

// 会话参数可在画布打开后补齐，只有项目或画布变化才需要重读图。
function projectFlowKey(projectId: string, flowId: string): string {
  return JSON.stringify([projectId, flowId]);
}

// 保留路由、项目面板和会话绑定三种入口，按请求序号隔离加载结果。
export function useCanvasProjectSession() {
  const navigate = useNavigate()
  const location = useLocation()
  const currentFlow = useUIStore((s) => s.currentFlow);
  const currentProject = useUIStore((s) => s.currentProject);
  // 审核归属整张画布；切换或卸载清理，节点输入框收起不影响审核任务。
  React.useEffect(() => () => clearCanvasMaterialAudits(currentProject?.id, currentFlow.id), [currentProject?.id, currentFlow.id]);
  const [projects, setProjects] = React.useState<ProjectDto[]>([]);
  const { setCurrentProject, setDirty, setCurrentFlow } = useUIActions();
  const authUser = useAuth((state) => state.user);
  const loadProjectRequestSeq = React.useRef(0);
  const isHydratingProjectFlowRef = React.useRef(false);
  const [isHydrating, setIsHydrating] = React.useState(false);
  const [loadedSnapshot, setLoadedSnapshot] = React.useState<FlowDto | null>(null);
  const [loadError, setLoadError] = React.useState('');
  const [projectSelectionReady, setProjectSelectionReady] =
    React.useState(false);
  const studioParams = React.useMemo(() => new URLSearchParams(location.search), [location.search]);
  const studioProjectId = studioParams.get('projectId')?.trim() || '';
  const studioFlowId = studioParams.get('flowId')?.trim() || '';
  const studioSessionId = studioParams.get('sessionId')?.trim() || '';
  // 项目面板切换选择后，旧 URL 会话不再用于新项目，随后由 URL 同步完成导航。
  const routeSessionId = currentProject?.id === studioProjectId ? studioSessionId : '';

  const sessions = useCanvasChatSession(
    authUser && projectSelectionReady ? currentProject?.id || "" : "",
    currentProject?.id === studioProjectId ? studioFlowId : '',
    routeSessionId,
    loadedSnapshot,
  );
  const loadedProjectEntry = React.useRef("");

  // 退出项目时保留可用的画布名称，避免重复写入相同的本地状态。
  const detachCurrentFlowFromProject = React.useCallback(() => {
    const uiState = useUIStore.getState();
    const nextFlowName =
      String(
        uiState.currentFlow.name || uiState.currentProject?.name || "未命名",
      ).trim() || "未命名";
    if (
      !uiState.currentFlow.id &&
      uiState.currentFlow.source === "local" &&
      uiState.currentFlow.name === nextFlowName
    ) {
      return;
    }
    setCurrentFlow({
      id: null,
      name: nextFlowName,
      source: "local",
      ownerType: null,
      ownerId: null,
    });
  }, [setCurrentFlow]);

  // 切换目标与显式重新加载共用清理顺序，避免上个项目的图被保存到新画布。
  const prepareProjectFlow = React.useCallback((projectId: string, flowId: string, name: string) => {
    useRFStore.setState({ nodes: [], edges: [], nextGroupId: 1 });
    useUIStore.getState().setPendingInitialView(null);
    setCurrentFlow({ id: flowId, name, source: "server", ownerType: "project", ownerId: projectId });
    setDirty(false);
  }, [setCurrentFlow, setDirty]);

  // 登录用户就绪后加载三份配置快照，供会话区与画布节点共享。
  React.useEffect(() => {
    const catalog = useCanvasModelCatalogStore.getState();
    if (authUser?.id) void catalog.loadForUser(authUser.id);
    else catalog.clear();
  }, [authUser?.id]);

  // 项目和画布 ID 已足以定位快照；会话 ID 缺失时仍直接使用 URL 画布。
  React.useEffect(() => {
    setProjectSelectionReady(false);
    // 根据当前登录用户加载其项目；退出登录时清空项目和画布
    if (!authUser) {
      setProjects([]);
      setCurrentProject(null);
      useRFStore.setState({ nodes: [], edges: [], nextGroupId: 1 });
      setCurrentFlow({
        id: null,
        name: "未命名",
        source: "local",
        ownerType: null,
        ownerId: null,
      });
      setDirty(false);
      setProjectSelectionReady(true);
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    if (studioProjectId && studioFlowId) {
      const uiState = useUIStore.getState();
      const sourceProject = (location.state as { project?: { id: string; name: string; version?: number } } | null)?.project;
      const project = uiState.currentProject?.id === studioProjectId ? uiState.currentProject
        : sourceProject?.id === studioProjectId ? sourceProject : { id: studioProjectId, name: '未命名项目' };
      setCurrentProject(project);
      if (uiState.currentFlow.id !== studioFlowId || uiState.currentFlow.ownerId !== studioProjectId) {
        prepareProjectFlow(studioProjectId, studioFlowId, '画布 1');
      }
      setProjectSelectionReady(true);
      return;
    }
    // 旧链接按完整项目列表定位目标；路由离开后停止翻页且忽略迟到结果。
    const loadProjects = async () => {
      try {
        const normalizedProjects = await listAllProjectPages(controller.signal);
        if (cancelled) return;
        setProjects(normalizedProjects);
        const existing = useUIStore.getState().currentProject;
        const url = new URL(window.location.href);
        const pidFromUrl = url.searchParams.get("projectId");
        const selection = resolveStudioProjectSelection({
          projects: normalizedProjects,
          requestedProjectId: pidFromUrl,
          existingProject: existing,
        });
        const selectedProject = normalizedProjects.find(project => project.id === selection?.id);

        if (selectedProject) {
          setCurrentProject({
            id: selectedProject.id,
            name: selectedProject.name,
            version: selectedProject.version,
          });
          return;
        }

        setCurrentProject(null);
        detachCurrentFlowFromProject();
      } catch (error: unknown) {
        if (!cancelled) {
          setCurrentProject(null);
          detachCurrentFlowFromProject();
          notifications.show({
            title: "项目初始化失败",
            message: resolveErrorMessage(error, "网络或服务器错误"),
            color: "red",
          });
        }
      } finally {
        if (!cancelled) {
          setProjectSelectionReady(true);
        }
      }
    };
    void loadProjects();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [
    authUser?.id,
    studioProjectId,
    studioFlowId,
    detachCurrentFlowFromProject,
    setCurrentProject,
    setCurrentFlow,
    setDirty,
    prepareProjectFlow,
  ]);

  // 画布内项目面板仍通过共享状态切换项目；该入口按目标详情取得新画布身份。
  React.useEffect(() => {
    const selectedId = useUIStore.getState().currentProject?.id;
    if (!projectSelectionReady || !selectedId || selectedId === studioProjectId || !studioFlowId) return;
    const controller = new AbortController();
    void getProjectChatDetail(selectedId, controller.signal)
      .then(project => {
        const flowId = project.canvases[0]?.id;
        if (!flowId) throw new Error('项目缺少可打开的画布');
        if (!controller.signal.aborted && useUIStore.getState().currentProject?.id === selectedId)
          navigate(buildStudioUrl({ projectId: selectedId, flowId }), { replace: true });
      })
      .catch(error => {
        if (!controller.signal.aborted) toast(resolveErrorMessage(error, '切换项目失败，请重试'), 'error');
      });
    return () => controller.abort();
  }, [projectSelectionReady, currentProject?.id, studioProjectId, studioFlowId, navigate]);

  // 只在当前画布的会话绑定确认后补齐地址；replace 不改变画布身份和加载键。
  React.useEffect(() => {
    if (!projectSelectionReady || studioSessionId || !sessions.resolvedSessionId ||
      useUIStore.getState().currentProject?.id !== studioProjectId) return;
    const next = new URLSearchParams(location.search);
    next.set('sessionId', sessions.resolvedSessionId);
    navigate({ pathname: location.pathname, search: next.toString(), hash: location.hash }, { replace: true, state: location.state });
  }, [
    projectSelectionReady,
    currentProject?.id,
    studioProjectId,
    studioSessionId,
    sessions.resolvedSessionId,
    location.pathname,
    location.search,
    location.hash,
    location.state,
    navigate,
  ]);

  // 按 URL 加载图文档及项目名称、版本；会话参数变化不参与画布加载。
  const loadLatestProjectFlow = React.useCallback(
    async (project: { id: string; name: string }, flowId: string) => {
      const projectId = project.id;
      const projectName = project.name;
      const uiState = useUIStore.getState();
      const flowName = uiState.currentFlow.id === flowId ? uiState.currentFlow.name : projectName;
      const seq = ++loadProjectRequestSeq.current;
      isHydratingProjectFlowRef.current = true;
      setIsHydrating(true);
      setLoadedSnapshot(null);
      setLoadError('');
      prepareProjectFlow(projectId, flowId, flowName);

      try {
        const f = await getServerFlow(flowId);
        if (loadProjectRequestSeq.current !== seq || useUIStore.getState().currentProject?.id !== projectId) return;
        if (f.ownerId !== projectId) throw new Error('画布快照与当前项目不匹配');

        useRFStore.getState().load({ nodes: f.data.nodes, edges: f.data.edges });
        // 画布查询只用于节点和连线；进入页面时由当前节点决定显示视角。
        useUIStore.getState().setPendingInitialView({ kind: "fit" });
        setCurrentFlow({
          id: f.id,
          name: f.name,
          source: "server",
          ownerType:
            normalizeProjectCanvasOwnerType(f.ownerType) ||
            "project",
          ownerId: f.ownerId || projectId,
        });
        setDirty(false);
        setLoadedSnapshot(f);
        // 项目版本来自 projectData；顶层 version 仅属于画布，不能用于项目改名。
        if (f.projectData !== undefined) {
          setCurrentProject({ ...useUIStore.getState().currentProject, ...f.projectData });
        }
        loadedProjectEntry.current = projectFlowKey(projectId, f.id);

        // 画布加载完成后统一恢复 Job，避免旧视频轮询重复查询。
        resumeCanvasJobs(projectId, flowId);
      } catch (error: unknown) {
        if (loadProjectRequestSeq.current === seq) {
          const message = resolveErrorMessage(error, "读取服务端流程失败，当前画布未能恢复。");
          setLoadError(message);
          notifications.show({ title: "加载画布失败", message, color: "red" });
        }
      } finally {
        if (loadProjectRequestSeq.current === seq) {
          isHydratingProjectFlowRef.current = false;
          setIsHydrating(false);
        }
      }
    },
    [prepareProjectFlow, setCurrentFlow, setCurrentProject, setDirty],
  );

  // 项目和画布 ID 确定后立即加载图；只补会话参数不会再次读取图。
  React.useEffect(() => {
    if (!authUser || !projectSelectionReady) return;
    const pid = studioProjectId;
    if (!pid) return;
    const activeProject = useUIStore.getState().currentProject;
    if (!activeProject || activeProject.id !== pid) return;
    const flowId = studioFlowId;
    if (!flowId) return;
    const entryKey = projectFlowKey(pid, flowId);
    if (loadedProjectEntry.current === entryKey && useUIStore.getState().currentFlow.id === flowId) return;
    void loadLatestProjectFlow({ id: pid, name: activeProject.name }, flowId);
  }, [
    authUser?.id,
    projectSelectionReady,
    studioProjectId,
    studioFlowId,
    currentProject?.id,
    loadedSnapshot?.id,
    loadLatestProjectFlow,
  ]);

  const shouldShowFirstProjectModal = Boolean(
    authUser &&
    projectSelectionReady &&
    projects.length === 0 &&
    !currentProject?.id,
  );

  useCanvasAutoSave({
    projectId: currentProject?.id,
    flowId: currentFlow.id,
    isHydrating,
    isHydratingProjectFlowRef,
  });

  // 失败页仅重读当前路由指向的画布，不重置项目选择和会话身份。
  const retryLoad = () => loadLatestProjectFlow(
    { id: studioProjectId, name: currentProject?.name || '未命名项目' },
    studioFlowId,
  );

  return {
    sessions, currentProject, loadError, retryLoad, shouldShowFirstProjectModal,
    loading: Boolean(studioProjectId && studioFlowId && (!loadedSnapshot || isHydrating)),
  };
}
