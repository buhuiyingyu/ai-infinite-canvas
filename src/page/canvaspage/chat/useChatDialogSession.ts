// 绑定当前画布会话，集中处理输入、消息写入目标与运行锁。
import React from 'react'
import type { CanvasChatSession } from '@/api/projectChat'
import { rebaseSkillRefs } from '@/page/components/skills/inlineSkill'
import { createEmptyChatSessionRuntime, isChatInputLocked, useAiChatRuntimeStore, type ChatMessage, type ChatSessionRuntimeState } from "@/stores/chatRuntimeStore";
import { useLiveChatRunStore } from "@/stores/liveChatRunStore";
import { useUIStore } from "@/stores/uiStore";
import { pickChatSkill } from './chatSkillActions'
import { type ChatComposerMode } from "./chatRequestPayload";
import { resolveEffectiveChatSessionKey } from "./chatSessionKey";
import { rebaseChatMentions } from './museRefs';

// 当前草稿按会话 ID 读取，活动连接按项目和画布校验后的会话标识订阅。
export function useChatDialogSession(session: CanvasChatSession | null) {
  const runtimeBySessionId = useAiChatRuntimeStore((s) => s.runtimeBySessionId);
  const updateStoredSessionRuntime = useAiChatRuntimeStore(
    (s) => s.updateSessionRuntime,
  );
  const runningSessionIds = useAiChatRuntimeStore(state => state.runningSessionIds);
  const transitioning = useAiChatRuntimeStore(state => state.transitioning);
  const currentProjectId = useUIStore((s) =>
    s.currentProject?.id ? String(s.currentProject.id).trim() : "",
  );
  const currentFlowId = useUIStore((s) =>
    s.currentFlow?.id ? String(s.currentFlow.id).trim() : "",
  );
  const currentSessionId = session?.sessionId || "";
  const isLocalSessionSending = Boolean(runningSessionIds[currentSessionId]);
  const currentSessionRuntime = currentSessionId
    ? runtimeBySessionId[currentSessionId] || createEmptyChatSessionRuntime()
    : createEmptyChatSessionRuntime();
  const effectiveChatSessionKey = React.useMemo(() => {
    return resolveEffectiveChatSessionKey({
      session,
      projectId: currentProjectId,
      flowId: currentFlowId,
    });
  }, [session, currentFlowId, currentProjectId]);
  const activeLiveRun = useLiveChatRunStore(
    React.useCallback(
      (s) => s.runsBySessionKey[effectiveChatSessionKey] ?? null,
      [effectiveChatSessionKey],
    ),
  );
  const isSessionSending =
    isLocalSessionSending ||
    (activeLiveRun?.status === "running" &&
      activeLiveRun.sessionKey === effectiveChatSessionKey);

  // 按会话写入输入与消息，异步结果保持发起时的会话身份。
  const updateSessionRuntime = React.useCallback(
    (
      tabId: string,
      updater: (current: ChatSessionRuntimeState) => ChatSessionRuntimeState,
    ) => {
      const normalizedTabId = String(tabId || "").trim();
      if (!normalizedTabId) return;

      updateStoredSessionRuntime(normalizedTabId, updater);
    },
    [updateStoredSessionRuntime],
  );

  // 把输入更新写入当前会话运行态。
  const setDraft = React.useCallback(
    (nextDraft: React.SetStateAction<string>) => {
      const tabId = currentSessionId;
      updateSessionRuntime(tabId, (current) => {
        const value =
          typeof nextDraft === "function"
            ? nextDraft(current.draft)
            : nextDraft;
        return current.draft === value ? current : {
          ...current, draft: value, selectedSkills: rebaseSkillRefs(current.draft, value, current.selectedSkills),
          museMentions: rebaseChatMentions(current.draft, value, current.museMentions),
        };
      });
    },
    [currentSessionId, updateSessionRuntime],
  );

  // 把消息更新写入当前或指定会话，供异步事件沿用原会话。
  const setMessages = React.useCallback(
    (
      nextMessages: React.SetStateAction<ChatMessage[]>,
      targetTabId?: string,
    ) => {
      const tabId = String(targetTabId || "").trim() || currentSessionId;
      updateSessionRuntime(tabId, (current) => {
        const value =
          typeof nextMessages === "function"
            ? nextMessages(current.messages)
            : nextMessages;
        return current.messages === value
          ? current
          : { ...current, messages: value };
      });
    },
    [currentSessionId, updateSessionRuntime],
  );

  // 主动切换类型解除首页回填保护，保留选择和 Skill；运行中禁止修改。
  const selectComposerMode = (value: ChatComposerMode) => {
    if (isSessionSending || isChatInputLocked(currentSessionId)) return;
    updateStoredSessionRuntime(currentSessionId, current => ({ ...current, composerMode: value, composerSelectionBaseline: undefined }));
  };
  // 移除当前会话选中的技能，运行中保持输入锁定。
  const clearSkill = (key: string) => {
    if (isChatInputLocked(currentSessionId)) return;
    if (currentSessionRuntime.selectedSkills.some(skill => skill.key === key)) pickChatSkill(currentSessionId, null);
  };

  return {
    currentSessionId, currentSessionRuntime, currentProjectId, currentFlowId,
    effectiveChatSessionKey, activeLiveRun, isSessionSending, transitioning,
    updateSessionRuntime, setMessages, setDraft, selectComposerMode, clearSkill,
  };
}
