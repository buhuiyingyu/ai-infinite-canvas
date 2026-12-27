// 维护画布自动保存、显式静默保存与冻结快照的串行队列及订阅生命周期。
import React from "react";
import type { Edge, Node } from '@xyflow/react';
import type { FlowDto } from '@/lib/flows/flowTypes';
import { createCanvasSaveQueue, type CanvasSnapshotSave } from './canvasSaveQueue';
import { CanvasReadbackError } from '@/lib/flows/canvasSaveError';
import { withoutCanvasUploadPlaceholders } from './import/canvasUploadPlaceholder';
import { useRFStore } from "@/stores/canvasStore";
import { useUIStore, type CurrentFlowState } from "@/stores/uiStore";
import { useUIActions } from "@/storeHooks/useUIActions";
import { toast } from "@/components/toast";
import { saveProjectFlow } from "@/lib/projects/projectService";
import { normalizeProjectCanvasOwnerType } from "@/page/projectpage/projectCanvasEntry";

type CanvasGlobalWindow = Window & {
  silentSaveProject?: (source?: 'job') => Promise<void>;
  saveCanvasSnapshot?: CanvasSnapshotSave;
};

/** 比较业务内容与手动尺寸；服务端版本回写、展示及 DOM 测量不触发保存。 */
function persistentNodeData(data: Record<string, unknown>): string {
  const { version: _version, ...graphNode } = (data.graphNode ?? {}) as Record<string, unknown>;
  return JSON.stringify({ kind: data.kind, source: data.source, label: data.label, inputs: data.inputs,
    prompt: data.prompt, taskId: data.taskId, videoTaskId: data.videoTaskId,
    status: data.status, lastError: data.lastError, content: data.content, graphNode,
    persistedSize: data.persistedSize });
}

// 忽略上传展示占位与 React Flow 的 DOM 测量；仅业务数据、显式尺寸和位置变化安排保存。
function persistentGraphChanged(next: { nodes: Node[]; edges: Edge[] }, before: { nodes: Node[]; edges: Edge[] }): boolean {
  const current = withoutCanvasUploadPlaceholders(next);
  const previous = withoutCanvasUploadPlaceholders(before);
  if (current.nodes.length !== previous.nodes.length || current.edges.length !== previous.edges.length) return true;
  if (current.nodes.some((node, index) => {
    const old = previous.nodes[index];
    return node.id !== old.id || node.type !== old.type || node.parentId !== old.parentId ||
      (node.data !== old.data && persistentNodeData(node.data) !== persistentNodeData(old.data)) ||
      node.position.x !== old.position.x || node.position.y !== old.position.y ||
      node.style?.width !== old.style?.width || node.style?.height !== old.style?.height;
  })) return true;
  return current.edges.some((edge, index) => {
    const old = previous.edges[index];
    return edge.id !== old.id || edge.source !== old.source || edge.target !== old.target ||
      edge.sourceHandle !== old.sourceHandle || edge.targetHandle !== old.targetHandle ||
      (edge.data !== old.data && JSON.stringify(edge.data) !== JSON.stringify(old.data));
  });
}

type AutoSaveOptions = {
  projectId: string | null | undefined;
  flowId: CurrentFlowState['id'];
  isHydrating: boolean;
  isHydratingProjectFlowRef: React.RefObject<boolean>;
};

// 加载期间暂停监听；同步标记还要挡住 React 提交新状态之前清空旧图触发的订阅。
export function useCanvasAutoSave({ projectId, flowId, isHydrating, isHydratingProjectFlowRef }: AutoSaveOptions) {
  const { setDirty, setCurrentFlow } = useUIActions();
  const lastSilentSaveErrorRef = React.useRef("");
  const silentSaveInFlightRef = React.useRef(false);
  const silentSaveQueuedRef = React.useRef(false);
  const silentSavePromiseRef = React.useRef<Promise<void> | null>(null);
  const autoSaveTimerRef = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const saveQueueRef = React.useRef(createCanvasSaveQueue());
  const saveScopeRef = React.useRef<{ pendingJob: boolean } | null>(null);

  // 自动保存错误只提示一次；冲突提示重新进入画布，避免继续使用失效版本基线。
  const notifySilentSaveError = React.useCallback((error: unknown, jobFlowId?: string | null) => {
    const readback = error instanceof CanvasReadbackError;
    const detail = (readback ? error.cause : error) as {
      status?: number; code?: string | number; response?: { status?: number; headers?: Record<string, string> }
    } | null;
    const typedError = error as {
      message?: unknown;
      code?: unknown;
      status?: unknown;
    };
    const code =
      typeof typedError?.code === "string" ? typedError.code.trim() : "";
    const status =
      typeof typedError?.status === "number"
        ? typedError.status
        : Number(typedError?.status);
    const message =
      status === 409
        ? "画布版本已冲突，请重新进入画布核对后再编辑。"
      : code === "project_not_found" || status === 404
        ? "当前项目已不存在，自动保存失败。请重新选择项目或新建项目。"
        : typeof typedError?.message === "string" && typedError.message.trim()
          ? typedError.message.trim()
          : "自动保存失败";
    const text = jobFlowId && typeof detail?.code === 'number' ? `${message}（错误码 ${detail.code}）` : message;
    if (lastSilentSaveErrorRef.current === text) return;
    lastSilentSaveErrorRef.current = text;
    if (jobFlowId) {
      // 仅记录可定位请求的标识，避免输出请求正文和鉴权信息。
      console.warn('画布任务保存异常', {
        flowId: jobFlowId, stage: readback ? '回读' : '保存', code: detail?.code,
        status: detail?.response?.status ?? detail?.status, requestId: detail?.response?.headers?.['x-request-id'],
        operationId: readback ? error.operationId : undefined, nodeIds: readback ? error.nodeIds : undefined,
      });
    }
    toast(text, "error");
  }, []);

  // 静默保存当前画布；异步返回时核对归属，避免离开期间覆盖新画布状态。
  // 自动保存同样使用创建项目时返回的画布与版本，避免重复创建。
  const performSilentSave = async () => {
    // 取快照前到达的结果已包含在本批。只有此后新落图的任务才需要另一次保存。
    const scope = saveScopeRef.current;
    const includesJob = scope?.pendingJob;
    if (scope) scope.pendingJob = false;
    const { currentProject: proj, currentFlow: flow, isDirty } = useUIStore.getState();
    if (isHydratingProjectFlowRef.current || !isDirty || !proj?.id) return;

    const { nodes, edges } = useRFStore.getState();
    const flowName = flow.name || "未命名";
    try {
      // 未取得默认画布时只报错，保存不能退化为新增画布。
      if (!flow.id) throw new Error("默认画布尚未就绪，请重新加载项目。");
      const saved = await saveProjectFlow({
        id: flow.id,
        projectId: proj.id,
        name: flowName,
        nodes,
        edges,
      });
      // 离开无需等待聊天的保存准备；旧请求仍可完成，但不能回写新项目或画布。
      const current = useUIStore.getState();
      if (scope !== saveScopeRef.current || current.currentProject?.id !== proj.id || current.currentFlow.id !== flow.id) return;
      setCurrentFlow({
        id: saved.id,
        name: flowName,
        source: "server",
        ownerType:
          normalizeProjectCanvasOwnerType(saved.ownerType) ||
          flow.ownerType ||
          "project",
        ownerId:
          saved.ownerId ||
          flow.ownerId ||
          proj.id,
      });
      // 静默保存请求使用的是调用前快照；期间新增的媒体节点须再保存一次。
      const latest = useRFStore.getState();
      // 不可用卡片的草稿仍在页面中。保留未保存提示，但不能仅因它存在就循环保存。
      if (persistentGraphChanged(latest, { nodes, edges })) silentSaveQueuedRef.current = true;
      else if (!latest.nodes.some(node => node.data.saveUnavailable || node.data.rejectedDeletedId)) setDirty(false);
      lastSilentSaveErrorRef.current = "";
    } catch (error) {
      // 切页后仍让原调用方收到拒绝，但不能把旧画布的提示带到新页面。
      const current = useUIStore.getState();
      if (scope === saveScopeRef.current && current.currentProject?.id === proj.id && current.currentFlow.id === flow.id) {
        notifySilentSaveError(error, includesJob ? flow.id : undefined);
      }
      throw error;
    }
  };

  // 普通静默保存仍等待本轮队列排空；每一轮单独入队，让重新生成能在后续保存前发送。
  const silentSave = (source?: 'job'): Promise<void> => {
    // 显式保存已接管此前的编辑，不能在失败后由旧定时器再次提交同一批写入。
    clearTimeout(autoSaveTimerRef.current);
    autoSaveTimerRef.current = undefined;
    if (source === 'job' && saveScopeRef.current) saveScopeRef.current.pendingJob = true;
    if (silentSaveInFlightRef.current) {
      silentSaveQueuedRef.current = true;
      return silentSavePromiseRef.current ?? Promise.resolve();
    }

    silentSaveInFlightRef.current = true;
    const pending = (async () => {
      try {
        do {
          silentSaveQueuedRef.current = false;
          // 等待冻结快照期间可能已经切页，旧队列不能读取新画布的运行态。
          const queuedScope = saveScopeRef.current;
          await saveQueueRef.current.run(() => {
            if (queuedScope !== saveScopeRef.current) {
              if (silentSaveQueuedRef.current) return Promise.resolve();
              throw new Error('画布已切换，已取消保存');
            }
            return performSilentSave();
          });
        } while (silentSaveQueuedRef.current);
      } finally {
        silentSaveInFlightRef.current = false;
        silentSavePromiseRef.current = null;
        // 前一轮异常会跳过循环尾部。仅接续尚未进入任何快照的新任务，不因失败重新提交原批次。
        if (saveScopeRef.current?.pendingJob) void silentSave().catch(() => undefined);
      }
    })();
    silentSavePromiseRef.current = pending;
    return pending;
  };

  // 导出普通保存和快照保存入口；快照保存只等待自身工作，普通保存保留原有等待语义。
  React.useEffect(() => {
    // 将 silentSave 函数挂载到全局，供其他组件调用
    const canvasWindow = window as CanvasGlobalWindow;
    canvasWindow.silentSaveProject = silentSave;
    saveScopeRef.current = { pendingJob: false };
    // 冻结快照的保存与生成受理共用一项队列工作；后续自动保存继续排队。
    const saveSnapshot: CanvasSnapshotSave = (snapshot, submit) => saveQueueRef.current.run(async () => {
      const ui = useUIStore.getState();
      if (ui.currentProject?.id !== snapshot.projectId || ui.currentFlow.id !== snapshot.id) throw new Error('画布已切换，已取消发送');
      let saved: FlowDto;
      try { saved = await saveProjectFlow(snapshot); }
      catch (error) { notifySilentSaveError(error); throw error; }
      return submit(saved);
    });
    canvasWindow.saveCanvasSnapshot = saveSnapshot;
    return () => {
      saveScopeRef.current = null;
      if (canvasWindow.silentSaveProject === silentSave) {
        delete canvasWindow.silentSaveProject;
      }
      if (canvasWindow.saveCanvasSnapshot === saveSnapshot) delete canvasWindow.saveCanvasSnapshot;
    };
  }, [flowId, projectId]);

  // 监听实际图和画布名称变化，拖动结束后合并快速操作；视角操作不触发保存。
  React.useEffect(() => {
    if (!projectId || !flowId || isHydrating) return;
    // 只安排当前画布的变更，快速连续操作共用一次保存窗口。
    const schedule = () => {
      if (isHydratingProjectFlowRef.current) return;
      setDirty(true);
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = setTimeout(() => {
        // 保存失败保留 dirty 和错误提示；只有新的编辑、任务结果或显式保存才再次入队。
        void silentSave().catch(() => undefined);
      }, 600);
    };
    const unsubscribeGraph = useRFStore.subscribe((state, before) => {
      if (!persistentGraphChanged(state, before)) return;
      // 操作区草稿仍需显式提交，但单独编辑时不启动自动保存。
      if (state.deferredGraphEdit !== before.deferredGraphEdit) setDirty(true);
      else schedule();
    });
    const unsubscribeUi = useUIStore.subscribe((state, before) => {
      if (state.currentFlow.name !== before.currentFlow.name) schedule();
    });
    return () => { clearTimeout(autoSaveTimerRef.current); autoSaveTimerRef.current = undefined; unsubscribeGraph(); unsubscribeUi(); };
  }, [projectId, flowId, isHydrating, setDirty]);
}
