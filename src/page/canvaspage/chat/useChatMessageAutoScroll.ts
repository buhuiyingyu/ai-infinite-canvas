// 在展开态跟随聊天消息，保留手动上翻和切换折叠内容时的阅读位置。
import React from "react";
import type { ChatMessage } from "@/stores/chatRuntimeStore";
import type { PendingAskUserState } from "./askUserPrompt";
import type { AiChatPreferenceMode } from "./chatPanelLayout";
import { isViewportNearBottom, listenForChatScrollIntent, messageScrollKey } from "./chatScroll";

type UseChatMessageAutoScrollProps = {
  sessionKey?: string;
  hasErrorNotice?: boolean;
  historyAnchorScrollTopRef?: React.RefObject<number | null>;
  preserveScrollPosition?: boolean;
  viewportRef: React.RefObject<HTMLDivElement | null>;
  messagesContentRef: React.RefObject<HTMLDivElement | null>;
  shouldAutoScrollRef: React.RefObject<boolean>;
  canShowHistory: boolean;
  mode: AiChatPreferenceMode;
  visibleMessages: ChatMessage[];
  messages: ChatMessage[];
  pendingAskUser: PendingAskUserState | null;
};

type DisclosureAnchor = {
  viewport: HTMLElement;
  content: HTMLElement;
  panel: Element | null;
  top: number;
};

// 管理触底、上翻和折叠定位；保留上翻至顶部的阅读位置，主动发送可等待首条消息视口挂载。
export function useChatMessageAutoScroll({
  sessionKey,
  hasErrorNotice = false,
  historyAnchorScrollTopRef,
  preserveScrollPosition = false,
  viewportRef,
  messagesContentRef,
  shouldAutoScrollRef,
  canShowHistory,
  mode,
  visibleMessages,
  pendingAskUser,
}: UseChatMessageAutoScrollProps) {
  const [boundViewport, setBoundViewport] = React.useState<HTMLDivElement | null>(null);
  // Sheet 的 Portal 可能晚于父级副作用挂载；用真实 ref 通知重绑，而不是等待下一条消息。
  const bindViewport = React.useCallback((element: HTMLDivElement | null) => {
    viewportRef.current = element;
    setBoundViewport(element);
  }, [viewportRef]);
  const scrollFrameRef = React.useRef<number | null>(null);
  const disclosureRef = React.useRef<DisclosureAnchor | null>(null);
  const queuedScrollSession = React.useRef<string | undefined | null>(null);
  // 空会话不挂载消息视口，首条消息或错误提示出现时必须重新绑定滚动与尺寸监听。
  const hasMessageViewport = visibleMessages.length > 0 || pendingAskUser !== null || hasErrorNotice;

  // 释放消息区的临时占位，不改变用户上翻或历史前插设置的跟随偏好。
  const releaseDisclosure = React.useCallback(() => {
    const anchor = disclosureRef.current;
    if (!anchor) return;
    anchor.content.style.removeProperty("min-height");
    anchor.viewport.style.removeProperty("overflow-anchor");
    disclosureRef.current = null;
  }, []);

  // 在当前消息视口触底并允许后续消息继续自动滚动。
  const scrollToBottom = React.useCallback(() => {
    const el = viewportRef.current;
    if (!el) return;
    try {
      releaseDisclosure();
      if (historyAnchorScrollTopRef) historyAnchorScrollTopRef.current = null;
      el.scrollTop = el.scrollHeight;
      shouldAutoScrollRef.current = true;
    } catch {
      // 滚动节点失效时保持当前消息展示。
    }
  }, [historyAnchorScrollTopRef, releaseDisclosure]);

  // 合并同一帧的正文、卡片和视口变化；执行前再次检查用户是否已经上翻。
  const scheduleScrollToBottom = React.useCallback(() => {
    if (disclosureRef.current || !shouldAutoScrollRef.current || scrollFrameRef.current !== null) return;
    scrollFrameRef.current = window.requestAnimationFrame(() => {
      scrollFrameRef.current = null;
      if (!disclosureRef.current && shouldAutoScrollRef.current) scrollToBottom();
    });
  }, [scrollToBottom]);

  // 主动发送只登记一次跟随；消息 DOM 尚未挂载时由布局阶段完成，避免 initial 再拉回用户。
  const scrollToLatest = React.useCallback(() => {
    queuedScrollSession.current = viewportRef.current ? null : sessionKey;
    shouldAutoScrollRef.current = true;
    releaseDisclosure();
    scrollToBottom();
    scheduleScrollToBottom();
  }, [sessionKey, releaseDisclosure, scrollToBottom, scheduleScrollToBottom, shouldAutoScrollRef, viewportRef]);

  React.useLayoutEffect(() => {
    if (queuedScrollSession.current === null) return;
    if (queuedScrollSession.current !== sessionKey) { queuedScrollSession.current = null; return; }
    if (!canShowHistory || !viewportRef.current) return;
    queuedScrollSession.current = null;
    scrollToBottom();
  }, [sessionKey, canShowHistory, boundViewport, visibleMessages, scrollToBottom, viewportRef]);

  // scroll 也可能来自焦点移动、卡片收缩或浏览器锚定，只用它恢复触底跟随，不据此判定主动上翻。
  const syncAutoScrollPreference = React.useCallback(() => {
    const el = viewportRef.current;
    if (!el) return;
    const anchor = disclosureRef.current;
    if (anchor) {
      if (el.scrollTop === anchor.top) return;
      // 上翻时逐步释放消息区占位，不能把占位形成的底边误判为用户主动触底。
      if (el.scrollTop < anchor.top && el.scrollTop > 0) {
        anchor.top = el.scrollTop;
        anchor.content.style.minHeight = `${anchor.top + el.clientHeight}px`;
        // 连续拖动可能刚越过占位几像素，离开贴底范围前仍按上翻处理，避免中途又被拉回。
        if (isViewportNearBottom(el)) return;
      }
      releaseDisclosure();
      shouldAutoScrollRef.current = false;
    }
    // 锚点恢复也会产生 scroll；只有位置再次被用户改变后才恢复触底判断。
    const anchorTop = historyAnchorScrollTopRef?.current;
    if (preserveScrollPosition && anchorTop != null && Math.abs(el.scrollTop - anchorTop) < 1) {
      return;
    }
    if (historyAnchorScrollTopRef) historyAnchorScrollTopRef.current = null;
    if (isViewportNearBottom(el)) shouldAutoScrollRef.current = true;
    else scheduleScrollToBottom();
  }, [historyAnchorScrollTopRef, preserveScrollPosition, releaseDisclosure, scheduleScrollToBottom]);

  // 内容和待确认状态共同驱动滚动，避免只按消息数量判断。
  const scrollKey = React.useMemo(
    () => messageScrollKey(visibleMessages, pendingAskUser),
    [pendingAskUser, visibleMessages],
  );

  React.useLayoutEffect(() => {
    if (!canShowHistory) return;
    // 折叠中到达的流式更新不能抢走位置，之后的真实消息继续按原偏好跟随。
    const panel = disclosureRef.current?.panel;
    if (panel?.matches("[data-starting-style], [data-ending-style]") || panel?.getAnimations?.().length) return;
    releaseDisclosure();
    scheduleScrollToBottom();
  }, [canShowHistory, scrollKey, releaseDisclosure, scheduleScrollToBottom]);

  React.useEffect(() => {
    if (!canShowHistory) return;
    const contentEl = messagesContentRef.current;
    const viewportEl = viewportRef.current;
    if (!contentEl || !viewportEl || typeof ResizeObserver === "undefined") return;

    const resizeObserver = new ResizeObserver(entries => {
      // 消息折叠只改变内容高度。输入区或窗口改变视口尺寸时，旧的底边不再适用。
      if (entries.some(entry => entry.target === viewportEl)) releaseDisclosure();
      scheduleScrollToBottom();
    });

    // 观察自然高度，包含悬浮任务预留的内边距；外层有最小高度时也能收到逐帧变化。
    const messages = contentEl.querySelector<HTMLElement>(".tc-ai-chat__messages") ?? contentEl;
    resizeObserver.observe(messages, { box: "border-box" });
    // 输入区变高或窗口缩放会缩小消息视口，即使内容高度不变也要继续贴底。
    resizeObserver.observe(viewportEl);
    return () => {
      resizeObserver.disconnect();
    };
  }, [canShowHistory, hasMessageViewport, sessionKey, boundViewport, releaseDisclosure, scheduleScrollToBottom]);

  // 根据用户输入暂停跟随，防止下一帧触底把真实的上翻操作拉回。
  React.useEffect(() => {
    if (!canShowHistory) return;
    const viewportEl = viewportRef.current;
    if (!viewportEl) return;

    // 仅在消息区保留阅读位置。内容变短时由底部空白吸收高度差，避免浏览器回退 scrollTop。
    const holdDisclosure = (event: MouseEvent) => {
      const trigger = event.target instanceof Element && event.target.closest('[data-slot="collapsible-trigger"]');
      const content = messagesContentRef.current;
      if (!trigger || !content) return;
      const panel = trigger.closest('[data-slot="collapsible"]')?.querySelector('[data-slot="collapsible-content"]') ?? null;
      const top = viewportEl.scrollTop;
      disclosureRef.current = { viewport: viewportEl, content, panel, top };
      viewportEl.style.setProperty("overflow-anchor", "none");
      content.style.minHeight = `${top + viewportEl.clientHeight}px`;
    };
    // 被动滚轮回调执行时浏览器可能已滚到顶部，用内容是否超出视口区分上翻与短会话空滚。
    const pauseFollowing = () => {
      if (viewportEl.scrollHeight > viewportEl.clientHeight) shouldAutoScrollRef.current = false;
    };
    viewportEl.addEventListener("click", holdDisclosure, true);
    viewportEl.addEventListener("scroll", syncAutoScrollPreference, { passive: true });
    const stopListening = listenForChatScrollIntent(viewportEl, pauseFollowing);
    return () => {
      viewportEl.removeEventListener("click", holdDisclosure, true);
      releaseDisclosure();
      viewportEl.removeEventListener("scroll", syncAutoScrollPreference);
      stopListening();
    };
  }, [canShowHistory, hasMessageViewport, sessionKey, boundViewport, releaseDisclosure, syncAutoScrollPreference]);

  React.useEffect(() => () => {
    // 切换会话或卸载时取消旧帧，不能把新会话的视口拉到底。
    if (scrollFrameRef.current !== null) window.cancelAnimationFrame(scrollFrameRef.current);
    scrollFrameRef.current = null;
  }, [canShowHistory, sessionKey]);

  // muse 前插历史不触发强制触底，普通聊天保留原有计数和待确认依赖。
  const forcedMessageCount = preserveScrollPosition ? 0 : visibleMessages.length;
  const forcedPendingAsk = preserveScrollPosition ? null : pendingAskUser;
  React.useEffect(() => {
    if (typeof window === "undefined") return;
    if (!canShowHistory) return;
    shouldAutoScrollRef.current = true;
    scheduleScrollToBottom();
  }, [
    canShowHistory,
    mode,
    scheduleScrollToBottom,
    sessionKey,
    forcedMessageCount,
    forcedPendingAsk,
  ]);

  return { scrollToLatest, bindViewport };
}
