// Studio 画布入口，装配画布、导航、会话及各类浮层。
import { Button } from "@/components/AppButton";
import CanvasLoading from '@/app/CanvasLoading';
import React from "react";
import { useNavigate } from 'react-router'
import Canvas from "@/page/canvaspage/Canvas";
import KeyboardShortcuts from "@/page/canvaspage/KeyboardShortcuts";
import { useUIStore } from "@/stores/uiStore";
import { useInsertMenuStore } from "@/stores/insertMenuStore";
import { modals } from "@/stores/modalStore";
import { useUIActions } from "@/storeHooks/useUIActions";
import { renameCanvasProject } from './renameCanvasProject'
import SubflowEditor from "@/page/canvaspage/flows/SubflowEditor";
import FloatingNav from "@/page/canvaspage/panels/FloatingNav";
import BodyPortal from "@/components/BodyPortal";
import AddNodePanel from "@/page/canvaspage/panels/AddNodePanel";
import CanvasArchivePanel from "@/page/canvaspage/panels/CanvasArchivePanel";
import ProjectPanel from "@/page/projectpage/components/ProjectPanel";
import ParamModal from "@/page/canvaspage/panels/ParamModal";
import PreviewModal from "@/page/assetpage/components/PreviewModal";
import AiChatDialog from "@/page/canvaspage/chat/AiChatDialog";
import { useCreateStudioProject } from '@/lib/projects/useCreateStudioProject'
import { resolveErrorMessage } from '@/lib/projects/projectError'
import FirstProjectDialog from './panels/FirstProjectDialog'
import { useCanvasProjectSession } from './useCanvasProjectSession'

const WebCutVideoEditModalHost = React.lazy(() =>
  import("@/page/assetpage/components/WebCutVideoEditModalHost").then((module) => ({
    default: module.WebCutVideoEditModalHost,
  })),
);

// 统一处理离开时的浮层清理，在加载、错误与编辑视图之间保留首建表单的草稿和操作身份。
export default function CanvasApp() {
  const navigate = useNavigate()
  // 全局 Store 跨路由存活；离开时清除浮层及其上下文，避免返回后重新弹出。
  React.useEffect(() => () => {
    useUIStore.setState({
      activePanel: null,
      panelAnchorY: null,
      subflowNodeId: null,
      paramNodeId: null,
      preview: null,
      webcutVideoEditModal: { open: false, payload: null },
    });
    useInsertMenuStore.getState().closeMenu();
    modals.closeAll();
  }, []);
  const subflowNodeId = useUIStore((s) => s.subflowNodeId);
  const webCutVideoEditOpen = useUIStore((s) => s.webcutVideoEditModal.open);
  const { closeSubflow, setActivePanel } = useUIActions();
  const { sessions, currentProject, shouldShowFirstProjectModal, loadError, retryLoad, loading } = useCanvasProjectSession();
  const [firstProjectName, setFirstProjectName] = React.useState("我的第一个项目");
  const [firstProjectError, setFirstProjectError] = React.useState("");
  const { creating, createProject } = useCreateStudioProject({
    name: firstProjectName.trim() || "我的第一个项目",
    replace: true,
    onStart: () => setFirstProjectError(""),
    onError: (error) => setFirstProjectError(resolveErrorMessage(error, "创建项目失败，请重试")),
  });

  if (loadError) return <main role="alert" className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
    <p>加载画布失败：{loadError}</p>
    <Button onClick={() => void retryLoad()}>重试加载画布</Button>
    <Button variant="ghost" onClick={() => navigate('/projects')}>返回项目列表</Button>
  </main>;
  if (loading) return <CanvasLoading title="正在加载画布…" />;

  return (
    <div>
      <header className="app-shell-header bg-transparent border-0 h-0 overflow-visible" />
      {/* 移除左侧固定栏，改为悬浮灵动岛样式 */}
      <main className="app-shell-main">
        {/* 画布铺满页面并延伸到透明导航下方；聊天抽屉覆盖画布，内部操作条独立让位。 */}
        <div
          onClick={(e: React.MouseEvent<HTMLDivElement>) => {
            const el = e.target as HTMLElement;
            if (
              !el.closest("[data-ux-floating]") &&
              !el.closest("[data-ux-panel]") &&
              !el.closest('[data-slot="dialog-content"]') &&
              !el.closest('[data-slot="alert-dialog-content"]')
            ) {
              setActivePanel(null);
            }
          }}
          className="app-shell-main-box w-full h-screen overflow-hidden"
        >
          <Canvas />
        </div>
      </main>
      {/* 右侧属性栏已移除：节点采取顶部操作条 + 参数弹窗 */}
      <KeyboardShortcuts />
      <FloatingNav className="app-floating-nav isolate" projectName={currentProject?.name || ""} projectId={currentProject?.id}
        onRenameProject={renameCanvasProject} />
      <BodyPortal>
        <AddNodePanel />
        <ProjectPanel />
        <CanvasArchivePanel />
        <AiChatDialog sessions={sessions} />
      </BodyPortal>
      <ParamModal />
      <PreviewModal />
      {webCutVideoEditOpen && (
        <React.Suspense fallback={null}>
          <WebCutVideoEditModalHost />
        </React.Suspense>
      )}
      <FirstProjectDialog
        open={shouldShowFirstProjectModal}
        name={firstProjectName}
        error={firstProjectError}
        creating={creating}
        onNameChange={(name) => {
          setFirstProjectName(name);
          if (firstProjectError) setFirstProjectError("");
        }}
        onCreate={createProject}
      />
      {subflowNodeId && (
        <SubflowEditor nodeId={subflowNodeId} onClose={closeSubflow} />
      )}
    </div>
  );
}
