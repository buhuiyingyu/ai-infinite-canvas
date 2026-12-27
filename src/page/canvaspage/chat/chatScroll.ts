// 提供聊天消息滚动判断、内容变化标识和主动上翻手势监听。
import type { ChatMessage } from "@/stores/chatRuntimeStore";
import type { PendingAskUserState } from "./askUserPrompt";

const AUTO_SCROLL_BOTTOM_THRESHOLD_PX = 8;

// 计算视口内容距离底部的像素数。
function getScrollDistanceToBottom(element: HTMLDivElement): number {
  return Math.max(
    0,
    element.scrollHeight - element.scrollTop - element.clientHeight,
  );
}

// 只在实际触底附近恢复跟随，避免用户阅读上一条消息时被新内容拉走。
export function isViewportNearBottom(element: HTMLDivElement): boolean {
  return getScrollDistanceToBottom(element) <= AUTO_SCROLL_BOTTOM_THRESHOLD_PX;
}

// 识别正文、卡片、附件和追问的变化，消息条数不变时也能响应流式更新。
export function messageScrollKey(messages: ChatMessage[], pendingAskUser: PendingAskUserState | null): string {
  const content = messages.map(message =>
    `${message.id}:${message.ts}:${message.content}:${JSON.stringify(message.parts)}:${message.assets?.map((asset) => `${asset.title}:${asset.url}:${asset.thumbnailUrl || ""}`).join("|") || ""}`,
  ).join("\n");
  const pending = pendingAskUser ? `${pendingAskUser.action_id}:${JSON.stringify(pendingAskUser)}` : "";
  return [content, pending].join("\n");
}

// 区分主动上翻与布局引起的滚动，返回只解绑本次视口和相邻滚动条的清理函数。
export function listenForChatScrollIntent(viewportEl: HTMLDivElement, pauseFollowing: () => void) {
  const scrollArea = viewportEl.closest('[data-slot="scroll-area"]') ?? viewportEl;
  let touchY: number | null = null;
  // 向上的滚轮或触控板手势代表主动阅读较早内容。
  const handleWheel = (event: WheelEvent) => {
    if (!event.ctrlKey && event.deltaY < 0) pauseFollowing();
  };
  // 记录单指起点，多指缩放不作为翻阅消息处理。
  const handleTouchStart = (event: TouchEvent) => {
    touchY = event.touches.length === 1 ? event.touches[0].clientY : null;
  };
  // 手指向下拖动使消息向上翻阅；不阻止浏览器默认手势。
  const handleTouchMove = (event: TouchEvent) => {
    const nextY = event.touches.length === 1 ? event.touches[0].clientY : null;
    if (touchY !== null && nextY !== null && nextY > touchY + 2) pauseFollowing();
    touchY = nextY;
  };
  // 只接收消息阅读按键，表单编辑和按钮的空格操作不改变滚动意图。
  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest('input, textarea, select, [contenteditable="true"], [role="combobox"], [role="listbox"], [role="slider"]')) return;
    if (['ArrowUp', 'PageUp', 'Home'].includes(event.key)
      || (event.key === ' ' && event.shiftKey && !target?.closest('button, [role="button"], a'))) pauseFollowing();
  };
  // 自定义滚动条位于视口旁边，按下时交还滚动控制，拖回底部由 scroll 恢复跟随。
  const handleScrollbarPointerDown = (event: Event) => {
    if (event.target instanceof Element && event.target.closest('[data-slot="scroll-area-scrollbar"]')) pauseFollowing();
  };

  viewportEl.addEventListener("wheel", handleWheel, { passive: true });
  viewportEl.addEventListener("touchstart", handleTouchStart, { passive: true });
  viewportEl.addEventListener("touchmove", handleTouchMove, { passive: true });
  viewportEl.addEventListener("keydown", handleKeyDown);
  scrollArea.addEventListener("pointerdown", handleScrollbarPointerDown, true);
  return () => {
    viewportEl.removeEventListener("wheel", handleWheel);
    viewportEl.removeEventListener("touchstart", handleTouchStart);
    viewportEl.removeEventListener("touchmove", handleTouchMove);
    viewportEl.removeEventListener("keydown", handleKeyDown);
    scrollArea.removeEventListener("pointerdown", handleScrollbarPointerDown, true);
  };
}
