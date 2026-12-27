// 维护 AI 对话面板展开、收起、宽度调整与输入焦点。
import React from "react";
import { AI_CHAT_LAYOUT_RESERVED_WIDTH_NONE, PANEL_WIDTH_DEFAULT, clampPanelWidth, reservedWidthForExpanded, type AiChatPreferenceMode } from "./chatPanelLayout";

// 拖动时立即写入两项宽度，React 提交和窗口缩放后沿用同一套画布避让计算。
function applyPanelWidth(style: CSSStyleDeclaration, width: number, mode: AiChatPreferenceMode) {
  style.setProperty("--tc-ai-chat-panel-width", `${width}px`);
  style.setProperty("--tc-ai-chat-reserved-width",
    mode === "compact" ? AI_CHAT_LAYOUT_RESERVED_WIDTH_NONE : reservedWidthForExpanded(width));
}

// 面板宽度只在本次项目访问内保留，收起时释放画布预留空间。
export function useChatPanelWidth(mode: AiChatPreferenceMode, currentProjectId: string) {
  const [expandedWidthPx, setExpandedWidthPx] = React.useState<number>(() =>
    clampPanelWidth(PANEL_WIDTH_DEFAULT),
  );
  const expandedWidthRef = React.useRef<number>(expandedWidthPx);
  React.useEffect(() => {
    expandedWidthRef.current = expandedWidthPx;
  }, [expandedWidthPx]);
  // 收起抽屉保留局部宽度；切换项目重置，离开页面后由卸载释放，不读取浏览器持久化偏好。
  React.useEffect(() => {
    setExpandedWidthPx(clampPanelWidth(PANEL_WIDTH_DEFAULT));
  }, [currentProjectId]);
  React.useEffect(() => {
    if (typeof window === "undefined") return;
    // 窗口尺寸变化时重新应用当前面板预留宽度。
    const onResize = () => {
      setExpandedWidthPx((prev) => {
        const next = clampPanelWidth(prev);
        return next === prev ? prev : next;
      });
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  React.useEffect(() => {
    if (typeof document === "undefined") return;
    const rootStyle = document.documentElement.style;
    applyPanelWidth(rootStyle, expandedWidthPx, mode);
    return () => {
      rootStyle.setProperty(
        "--tc-ai-chat-reserved-width",
        AI_CHAT_LAYOUT_RESERVED_WIDTH_NONE,
      );
    };
  }, [mode, expandedWidthPx]);
  return { expandedWidthRef, setExpandedWidthPx };
}

type UseChatPanelInteractionsInput = {
  mode: AiChatPreferenceMode;
  setMode: React.Dispatch<React.SetStateAction<AiChatPreferenceMode>>;
  expandedWidthRef: React.RefObject<number>;
  setExpandedWidthPx: React.Dispatch<React.SetStateAction<number>>;
  expandedInputRef: React.RefObject<{ focus: (options?: FocusOptions) => void } | null>;
};

// 在原调用位置注册面板焦点副作用，并保留拖拽宽度的指针事件处理。
export function useChatPanelInteractions({
  mode,
  setMode,
  expandedWidthRef,
  setExpandedWidthPx,
  expandedInputRef,
}: UseChatPanelInteractionsInput) {
  // 仅在折叠态切换到展开态。
  const expandChat = React.useCallback(() => {
    setMode((m) => {
      if (m !== "compact") return m;
      return "expanded";
    });
  }, []);

  // 将非折叠态收起。
  const collapseChat = React.useCallback(() => {
    setMode((m) => {
      if (m === "compact") return m;
      return "compact";
    });
  }, []);

  // 捕获拖拽指针并实时更新面板宽度变量。
  const onResizeHandlePointerDown = React.useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (mode !== "expanded") return;
      if (e.button !== 0) return;
      e.preventDefault();
      const handleEl = e.currentTarget;
      const startX = e.clientX;
      const startWidth = expandedWidthRef.current;
      const pointerId = e.pointerId;
      const rootEl = handleEl.closest(".tc-ai-chat") as HTMLElement | null;
      const rootStyle = document.documentElement.style;

      handleEl.setPointerCapture(pointerId);
      if (rootEl) rootEl.setAttribute("data-resizing", "true");
      document.body.classList.add("tc-ai-chat-resizing");

      // 根据指针位移更新宽度和画布预留空间。
      const onMove = (ev: PointerEvent) => {
        // 面板靠左放置，按指针位移增加宽度，不受左侧留白影响。
        const delta = ev.clientX - startX;
        const next = clampPanelWidth(startWidth + delta);
        expandedWidthRef.current = next;
        applyPanelWidth(rootStyle, next, mode);
      };

      // 结束宽度拖拽并提交最终面板宽度。
      const onUp = () => {
        handleEl.removeEventListener("pointermove", onMove);
        handleEl.removeEventListener("pointerup", onUp);
        handleEl.removeEventListener("pointercancel", onUp);
        if (rootEl) rootEl.removeAttribute("data-resizing");
        document.body.classList.remove("tc-ai-chat-resizing");
        setExpandedWidthPx(expandedWidthRef.current);
      };

      handleEl.addEventListener("pointermove", onMove);
      handleEl.addEventListener("pointerup", onUp);
      handleEl.addEventListener("pointercancel", onUp);
    },
    [mode],
  );

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    if (mode !== "expanded") return;
    const rafId = window.requestAnimationFrame(() => {
      expandedInputRef.current?.focus({ preventScroll: true });
    });
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [mode]);

  return { expandChat, collapseChat, onResizeHandlePointerDown };
}
