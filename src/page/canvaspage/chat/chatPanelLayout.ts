// 定义 AI 对话面板默认宽度与视口约束；宽度仅在本次项目访问期间维护。

export type AiChatPreferenceMode = "compact" | "expanded";

export const PANEL_WIDTH_DEFAULT = 720;
const PANEL_WIDTH_MIN = 360;
const PANEL_WIDTH_HARD_MAX = 1100;
const PANEL_WIDTH_VIEWPORT_RESERVE = 200;

export const AI_CHAT_LAYOUT_RESERVED_WIDTH_NONE = "0px";

// 把面板宽度限制在视口和面板允许范围内。
export function clampPanelWidth(px: number): number {
  const rounded = Math.round(Number.isFinite(px) ? px : PANEL_WIDTH_DEFAULT);
  if (typeof window === "undefined") {
    return Math.max(PANEL_WIDTH_MIN, Math.min(PANEL_WIDTH_HARD_MAX, rounded));
  }
  const viewportMax = Math.max(
    PANEL_WIDTH_MIN,
    window.innerWidth - PANEL_WIDTH_VIEWPORT_RESERVE,
  );
  const cap = Math.min(PANEL_WIDTH_HARD_MAX, viewportMax);
  return Math.max(PANEL_WIDTH_MIN, Math.min(cap, rounded));
}

// 计算展开态供画布操作区避让的宽度，包含悬浮面板左侧 16px 留白。
export function reservedWidthForExpanded(px: number): string {
  return `calc(min(${px}px, calc(100vw - 32px)) + 16px)`;
}
