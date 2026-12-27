import { Badge } from "@/components/ui/badge";
import React from "react";

import {
  getProjectChatDetail,
} from "@/api/projectChat";
import { buildStudioUrl } from "@/app/routes";
import { toast } from "@/components/toast";
import { useUIStore } from "@/stores/uiStore";
import { useLocation, useNavigate } from "react-router";

// 读取旧项目链接的默认画布，携带项目 version 和两个 ID 进入 Studio；不恢复旧版本字段。
export default function ProjectDefaultEntryRedirectPage({
  projectId,
}: {
  projectId: string;
}) {
  const navigate = useNavigate();
  const { state } = useLocation();
  const sourceProject = state?.project as
    | { id: string; version?: number }
    | undefined;
  React.useEffect(() => {
    const controller = new AbortController();
    const normalizedProjectId = String(projectId || "").trim();
    // 等待 StrictMode 的首次清理，避免同一次卡片进入重复读取详情。
    const timer = window.setTimeout(() => {
      if (!normalizedProjectId) {
        navigate("/projects", { replace: true });
        return;
      }
      void getProjectChatDetail(normalizedProjectId, controller.signal)
        .then((project) => {
          if (controller.signal.aborted) return;
          const flowId = project.canvases[0]?.id;
          if (!flowId) throw new Error('项目缺少可打开的画布');
          useUIStore
            .getState()
            .setCurrentProject({
              id: project.id,
              name: project.name,
              version:
                sourceProject?.id === project.id
                  ? sourceProject.version
                  : undefined,
            });
          navigate(buildStudioUrl({ projectId: project.id, flowId }), { replace: true });
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted) return;
          toast(
            error instanceof Error ? error.message : "打开项目失败，请稍后重试",
            "error",
          );
          navigate("/projects", { replace: true });
        });
    }, 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [navigate, projectId, sourceProject]);

  return (
    <div>
      <main>
        <div className="flex flex-wrap gap-3 justify-center items-center min-h-screen">
          <Badge variant="secondary">正在打开项目画布…</Badge>
        </div>
      </main>
    </div>
  );
}
