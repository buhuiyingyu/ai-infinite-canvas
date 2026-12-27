// 按会话持有流连接与发送准备，保证停止、回执和历史恢复使用各自的原始目标。
import React from 'react'
import type { CanvasChatSession } from '@/api/projectChat'
import { useAiChatRuntimeStore } from '@/stores/chatRuntimeStore'
import { useLiveChatRunStore } from "@/stores/liveChatRunStore";
import { showChatError } from './chatErrorPresentation';
import { cancelChatSession } from './chatCancellation';
import { findChatCancellation } from './chatCancellationState'
import { applyChatJob, applyChatParts } from './chatJobs';
import { applyMuseCanvasHistoryPage } from './chatMessageState';
import type { ChatPreparation } from './useChatSend';
import { chatStorageKey } from './chatStorage';
import type { ChatRecoveryReason, MuseCanvasRunControl, MuseCanvasRunDeps } from './museCanvasRun'
import type { useChatDialogSession } from './useChatDialogSession'

type RunControlOptions = Pick<ReturnType<typeof useChatDialogSession>,
  'currentProjectId' | 'currentFlowId' | 'currentSessionId' | 'setMessages' | 'updateSessionRuntime'
> & { session: CanvasChatSession | null }

// 每次挂载独立管理连接，重连请求通过引用调用当前恢复入口。
export function useChatRunControls({
  session, currentSessionId, currentProjectId, currentFlowId, setMessages, updateSessionRuntime,
}: RunControlOptions) {
  const preparationsRef = React.useRef<Map<string, ChatPreparation>>(new Map());
  const cancellationRef = React.useRef<Map<string, Promise<boolean>>>(new Map());
  // muse_canvas 的流控制柄按会话保存，卸载和明确中断只作用于对应会话。
  const museRunControlRef = React.useRef<Map<string, MuseCanvasRunControl>>(new Map());
  const commandScope = chatStorageKey('scope', currentProjectId, currentFlowId);
  const commandScopeRef = React.useRef(commandScope);
  commandScopeRef.current = commandScope;
  const commandsMounted = React.useRef(true);
  React.useEffect(() => { commandsMounted.current = true; return () => { commandsMounted.current = false; }; }, []);
  const recoveryRef = React.useRef<(tabId: string, reason?: ChatRecoveryReason) => Promise<void>>(async () => {});
  const museRunDeps = React.useMemo<MuseCanvasRunDeps>(() => ({
    setMessages,
    // 同步输入与 Skill 的运行锁，恢复统一由 useChatRunRecovery 协调。
    setRunning: (tabId, running) => {
      useAiChatRuntimeStore.getState().setRunning(tabId, running);
    },
    // 旧连接的清理只删除自身，不能注销后来建立的新连接。
    registerControl: (tabId, control, expected) => {
      if (control) museRunControlRef.current.set(tabId, control);
      else if (!expected || museRunControlRef.current.get(tabId) === expected) museRunControlRef.current.delete(tabId);
    },
    onParts: applyChatParts,
    onJob: (payload, context) => { void applyChatJob(payload, context); },
    // 会话错误统一进入消息列表，显示来源原文；旧会话和空消息由共用入口忽略。
    onRuntimeError: (tabId, _source, message) => {
      showChatError(tabId, message);
    },
    onHistoryPage: (tabId, page, messages, liveRunId) => updateSessionRuntime(tabId, current => applyMuseCanvasHistoryPage(current, page, messages, liveRunId)),
    reloadHistory: (tabId, reason) => {
      void recoveryRef.current(tabId, typeof reason === 'string' ? reason : reason?.attach === false ? 'reconnect-failed' : 'initial-load');
    },
  }), [setMessages]);

  // 停止绑定点击时的连接；业务回执直接收尾，失败交由恢复 Hook 核对接口状态。
  const stopConversation = React.useCallback((tabId: string): Promise<boolean> => {
    const existing = cancellationRef.current.get(tabId);
    if (existing) return existing;
    const binding = session?.sessionId === tabId ? session : null;
    if (!binding) return Promise.resolve(true);
    const scope = commandScopeRef.current;
    const stoppingControl = museRunControlRef.current.get(tabId);
    const stoppingRun = useLiveChatRunStore.getState().runsBySessionKey[tabId];
    // 连接仍是原对象，或无连接时仍是原运行状态，才处理停止结果。
    const isCurrent = () => {
      if (!commandsMounted.current || commandScopeRef.current !== scope || scope !== chatStorageKey('scope', currentProjectId, currentFlowId)) return false;
      if (stoppingControl && museRunControlRef.current.has(tabId)) return museRunControlRef.current.get(tabId) === stoppingControl;
      const current = useLiveChatRunStore.getState().runsBySessionKey[tabId];
      return current?.runId === stoppingRun?.runId && current?.userMessageId === stoppingRun?.userMessageId;
    };
    // 准备阶段立即结束本轮等待；已发送请求立即断流，只有明确 runId 才调用后台取消。
    const operation = (async () => {
      try {
        const preparing = preparationsRef.current.has(tabId);
        if (preparing) await preparationsRef.current.get(tabId)?.cancel();
        if (!isCurrent()) return false;
        // 发送准备已在本地取消，尚无服务端运行时不发中断接口。
        if (preparing && !museRunControlRef.current.has(tabId)) return true;
        return await cancelChatSession({
          sessionKey: binding.sessionId, control: museRunControlRef.current.get(tabId),
        });
      } catch (error) {
        if (!isCurrent()) return false;
        // 已登记的失败由取消提示呈现；恢复 Hook 独立核对接口，避免重复错误行。
        if (!findChatCancellation(binding.sessionId, stoppingControl?.runId() || stoppingRun?.runId,
          stoppingRun?.requestId || stoppingRun?.userMessageId)) showChatError(tabId, error instanceof Error ? error.message : String(error));
        return false;
      } finally {
        cancellationRef.current.delete(tabId);
      }
    })();
    cancellationRef.current.set(tabId, operation);
    return operation;
  }, [session, museRunDeps, currentProjectId, currentFlowId]);

  // 将当前会话的停止操作交给取消事务，供输入区展示请求进度。
  const interruptActiveChat = () => stopConversation(currentSessionId);
  return {
    commandScopeRef, commandsMounted, museRunControlRef, recoveryRef, museRunDeps,
    preparationsRef, interruptActiveChat,
  };
}
