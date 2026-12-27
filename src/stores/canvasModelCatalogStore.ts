// 保存画布类型、模型与空白模板三接口快照，供会话区和画布节点共用。
import { create } from "zustand";
import {
  getCanvasModels,
  type CanvasModelsResponse,
} from "@/api/canvasModels";
import {
  getCanvasConfig,
  getCanvasNodeTemplates,
  type CanvasConfigData,
  type CanvasNodeTemplatesData,
} from "@/api/canvasConfig";

type CatalogStatus = "idle" | "loading" | "ready" | "error";

type CanvasModelCatalogState = {
  userId: string | null;
  response: CanvasModelsResponse | null;
  config: CanvasConfigData | null;
  templates: CanvasNodeTemplatesData | null;
  status: CatalogStatus;
  error: string | null;
  loadForUser: (userId: string) => Promise<void>;
  clear: () => void;
};

let requestSequence = 0;
let loadingPromise: Promise<void> | null = null;

export const useCanvasModelCatalogStore = create<CanvasModelCatalogState>(
  (set, get) => ({
    userId: null,
    response: null,
    config: null,
    templates: null,
    status: "idle",
    error: null,
    // 同一用户的页面初始化只请求一次，直接采用接口数据，过期响应不能覆盖当前用户的目录。
    loadForUser: async (userId) => {
      const current = get();
      if (current.userId === userId && current.status === "loading") {
        if (loadingPromise) await loadingPromise;
        return;
      }
      if (current.userId === userId && (current.status === "ready" || current.status === "error"))
        return;
      const sequence = ++requestSequence;
      set({
        userId,
        response: null,
        config: null,
        templates: null,
        status: "loading",
        error: null,
      });
      const request = (async () => {
        try {
          const [response, configResponse, templatesResponse] =
            await Promise.all([
              getCanvasModels(),
              getCanvasConfig(),
              getCanvasNodeTemplates(),
            ]);
          if (sequence !== requestSequence) return;
          // 业务失败信封同样阻止目录就绪；版本仅原样保留，不参与判断。
          for (const result of [response, configResponse, templatesResponse]) {
            if (result?.code !== 200) throw new Error(result?.message || "画布配置加载失败");
          }
          set({
            response,
            config: configResponse.data,
            templates: templatesResponse.data,
            status: "ready",
            error: null,
          });
        } catch (error) {
          if (sequence === requestSequence) {
            set({
              response: null,
              config: null,
              templates: null,
              status: "error",
              error:
                error instanceof Error ? error.message : "画布配置加载失败",
            });
          }
        }
      })();
      loadingPromise = request;
      await request;
      if (loadingPromise === request) loadingPromise = null;
    },
    // 退出用户时清空内存目录，并阻止未完成的旧请求写回。
    clear: () => {
      ++requestSequence;
      set({
        userId: null,
        response: null,
        config: null,
        templates: null,
        status: "idle",
        error: null,
      });
    },
  }),
);
