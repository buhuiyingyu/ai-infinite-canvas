// 协调 AI 对话的会话状态、运行恢复、媒体引用与发送流程。
import React from "react";
import { requiresFaceAudit } from './chatAuditMaterials';
import { useChatCancellations } from './chatCancellationState';
import type { AiChatPreferenceMode } from './chatPanelLayout';
import { useChatModelSelection } from './useChatModelSelection';
import { lastAskBoundary, recoverPendingAskUserStateFromMessages, type PendingAskUserState } from "./askUserPrompt";
import { buildChatGenerationOptions } from './chatGenerationOptions';
import { isMuseCard } from './museMessageParts';
import { museActionKey } from './MuseToolPartCard';
import { useChatChecklistCanvas } from './useChatChecklistCanvas';
import { isChecklistFullySent } from './chatChecklistState';
import { useChatAskSubmission } from "./useChatAskSubmission";
import { useChatHistoryPages } from "./useChatHistoryPages";
import { useChatConflictRun } from './useChatConflictRun';
import { useChatMessageAutoScroll } from "./useChatMessageAutoScroll";
import { useChatNavigationGuard } from './useChatNavigationGuard';
import { useChatRunRecovery } from "./useChatRunRecovery";
import { useChatSend } from "./useChatSend";
import { type useCanvasChatSession } from './useCanvasChatSession';
import { useChatPanelInteractions, useChatPanelWidth } from './useChatPanelInteractions';
import { useChatDialogSession } from './useChatDialogSession';
import { useChatRunControls } from './useChatRunControls';
import { useChatComposerMaterials } from './useChatComposerMaterials';

// 保持 Entity 卡片及逐图详情入口，详情只读各视图已有标记，不叠加会话审核结果。
const displayAuditByUrl = Object.freeze({});

// 协调抽屉、历史、连接恢复与发送动作；普通重连不改变面板开合。
export function useAiChatDialogController(sessions: ReturnType<typeof useCanvasChatSession>) {
  const [mode, setMode] = React.useState<AiChatPreferenceMode>("compact");
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const { session, sessionsLoading } = sessions;
  const viewportRef = React.useRef<HTMLDivElement | null>(null);
  const messagesContentRef = React.useRef<HTMLDivElement | null>(null);
  const compactInputRef = React.useRef<HTMLTextAreaElement | null>(null);
  const expandedInputRef = React.useRef<{ focus: (options?: FocusOptions) => void } | null>(null);
  const shouldAutoScrollRef = React.useRef(true);
  const historyAnchorScrollTopRef = React.useRef<number | null>(null);
  const {
    currentSessionId, currentSessionRuntime, currentProjectId, currentFlowId,
    effectiveChatSessionKey, activeLiveRun, isSessionSending, transitioning,
    updateSessionRuntime, setMessages, setDraft, selectComposerMode, clearSkill,
  } = useChatDialogSession(session);
  const { draft, messages, selectedSkills, attachedDocs, composerMode, museMentions } = currentSessionRuntime;
  const selection = currentSessionRuntime.composerSelections[composerMode === 'image' ? 'image' : 'video'];
  const { modelId: selectedModelId, capabilityKey: selectedCapabilityKey, values: parameterValues } = selection;
  const {
    commandScopeRef, commandsMounted, museRunControlRef, recoveryRef, museRunDeps,
    preparationsRef, interruptActiveChat,
  } = useChatRunControls({ session, currentSessionId, currentProjectId, currentFlowId, setMessages, updateSessionRuntime });

  const isCompact = mode === "compact";
  const canShowHistory = mode === "expanded";
  const { actionStates, submitMuseAction } = useChatAskSubmission({
    currentSessionId, effectiveChatSessionKey, currentProjectId, currentFlowId,
    commandScopeRef, commandsMounted, museRunControlRef, recoveryRef,
    museRunDeps,
  });
  const pendingAskUser = React.useMemo<PendingAskUserState | null>(() => recoverPendingAskUserStateFromMessages(messages,
    (runId, actionId) => actionStates[museActionKey(effectiveChatSessionKey, runId, actionId)] === 'accepted'),
    [messages, actionStates, effectiveChatSessionKey]);
  const boundary = lastAskBoundary(messages);
  const hasPendingAction = Boolean(pendingAskUser) || messages.some((message, index) => message.parts?.some(part => isMuseCard(part) && part.type !== 'card.ask_user'
    && part.status === 'awaiting' && !part.read_only && Boolean(part.actions?.length)
    && (part.type !== 'card.generation_checklist' || (index > boundary && !isChecklistFullySent(part)))));
  useChatChecklistCanvas(messages, currentSessionId, currentProjectId, currentFlowId);
  React.useEffect(() => { if (hasPendingAction) setMode('expanded'); }, [hasPendingAction, setMode]);
  const showDockedBubble = isCompact && !pendingAskUser;
  const width = useChatPanelWidth(mode, currentProjectId);

  // 项目操作和离开画布都只取消原会话未发出的请求，已运行的连接由恢复流程管理。
  const cancelPreparation = React.useCallback(() => {
    void preparationsRef.current.get(currentSessionId)?.cancel();
  }, [currentSessionId, preparationsRef]);
  useChatNavigationGuard(cancelPreparation);
  // 清理闭包保留切换前的会话身份，防止迟到的保存或上传继续发起聊天。
  React.useEffect(() => cancelPreparation, [cancelPreparation, currentProjectId, currentFlowId]);
  const { recover, loading: historyLoading, retryConnection } = useChatRunRecovery({
    museRunDeps, museRunControlRef, session, currentFlowId, currentProjectId,
  });
  recoveryRef.current = recover;

  const historyPages = useChatHistoryPages({ tabId: currentSessionId, sessionId: effectiveChatSessionKey,
    projectId: currentProjectId, flowId: currentFlowId, nextCursor: currentSessionRuntime.historyNextCursor,
    hasMore: currentSessionRuntime.historyHasMore, historyRevision: currentSessionRuntime.historyRevision, viewportRef, shouldAutoScrollRef, historyAnchorScrollTopRef, updateSessionRuntime, canShowHistory });

  const { scrollToLatest, bindViewport } = useChatMessageAutoScroll({
    hasErrorNotice: Boolean(currentSessionRuntime.errorNotice || currentSessionRuntime.connectionPhase),
    preserveScrollPosition: true, historyAnchorScrollTopRef,
    sessionKey: effectiveChatSessionKey,
    viewportRef,
    messagesContentRef,
    shouldAutoScrollRef,
    canShowHistory,
    mode,
    visibleMessages: messages,
    messages,
    pendingAskUser,
  });

  const {
    counts, referenceMedia, attachmentItems, mentionMaterials, refsLoading, uploadsBlocked,
    removeReference, clearReferences, onUploadReferenceFiles, removeAttachedDoc,
  } = useChatComposerMaterials({
    currentSessionId, currentProjectId, currentFlowId, currentSessionRuntime, transitioning, updateSessionRuntime,
    fileInputRef, setMode,
  });
  const { models: composerModels, loading: composerModelsLoading,
    selectModel, selectCapability, selectParameter, materialCounts, materialLimitReason,
  } = useChatModelSelection(currentSessionId, composerMode, selection, isSessionSending || transitioning, counts);
  const selectedModel = composerModels.find(item => item.id === selectedModelId);

  // 收起只改变面板布局，服务端运行和当前 SSE 连接继续保留。
  const { expandChat, collapseChat, onResizeHandlePointerDown } = useChatPanelInteractions({
    mode, setMode, ...width, expandedInputRef,
  });

  // 发送已通过素材门禁的当前选择；参数值仍按接口原值投影。
  const getGenerationOptions = () => {
    if (composerMode === 'agent') return {};
    return buildChatGenerationOptions(composerMode, selectedModel, selectedCapabilityKey, parameterValues, selectedModelId);
  };
  const { send, canSendMessage, pendingSubmission, recoveryState } = useChatSend({
    museRunDeps, museMode: composerMode, museMentions, getGenerationOptions, preparationsRef,
    session, selectedSkills, currentSessionId, attachedDocs, currentFlowId, currentProjectId,
    draft, isSessionSending, mode, materialLimitReason,
    referenceMedia, selectedEntities: currentSessionRuntime.selectedEntities, attachmentsBlocked: uploadsBlocked, setMode,
    updateSessionRuntime, onUserMessageQueued: scrollToLatest,
  });
  const cancellations = useChatCancellations(effectiveChatSessionKey);
  const cancellationTargetRun = pendingSubmission ? pendingSubmission.acceptedRunId : activeLiveRun?.runId || recoveryState.activeRun?.runId;
  const currentCancellation = cancellations.find(record => Boolean(cancellationTargetRun && record.runId === cancellationTargetRun)
    || Boolean(pendingSubmission && record.requestId === pendingSubmission.payload.requestId));
  // 单纯查询历史或待确认请求时没有可停止的目标，不能借用上一轮的运行身份。
  const canStop = !currentSessionRuntime.connectionPhase || museRunControlRef.current.has(currentSessionId) || Boolean(cancellationTargetRun);
  const showStopButton = isSessionSending && canStop && (!currentCancellation || currentCancellation.status === 'cancelling' || Boolean(currentCancellation.resumedRunId));
  // 模型要求仅用于过滤历史消息中的失败提示，不触发审核请求。
  const auditRequired = requiresFaceAudit(composerMode, selectedModelId);
  // 消息附件保存的是审核快照，需单独派生给列表；不写回历史，切回审核模型时恢复原失败提示。
  const displayMessages = React.useMemo(() => auditRequired ? messages : messages.map(message =>
    message.role === 'user' && message.assets?.some(asset => asset.auditStatus === 'FAILED')
      ? { ...message, assets: message.assets.map(asset => asset.auditStatus === 'FAILED' ? { ...asset, auditStatus: undefined } : asset) }
      : message), [messages, auditRequired]);
  const conflictRun = useChatConflictRun({ tabId: currentSessionId, sessionId: effectiveChatSessionKey,
    projectId: currentProjectId, flowId: currentFlowId, pending: pendingSubmission, activeRunId: recoveryState.activeRun?.runId });
  return {
    historyPages, historyLoading, auditByUrl: displayAuditByUrl,
    sessionsLoading, transitioning,
    actionStates, submitMuseAction,
    mode,
    setMode,
    fileInputRef,
    onResizeHandlePointerDown,
    isCompact,
    collapseChat,
    expandChat,
    showDockedBubble,
    pendingAskUser,
    isSessionSending,
    showStopButton,
    isCancellationPending: currentCancellation?.status === 'cancelling',
    currentCancellation,
    canSendMessage: transitioning || Object.entries(actionStates).some(([key, state]) => key.startsWith(currentSessionId + ':') && state === 'submitting') ? false : canSendMessage && !uploadsBlocked,
    send, pendingSubmission, recoveryState, conflictRun,
    errorNotice: currentSessionRuntime.errorNotice,
    connection: currentSessionRuntime.connectionPhase
      ? { phase: currentSessionRuntime.connectionPhase, onRetry: retryConnection } : undefined,
    visibleMessages: displayMessages,
    referenceMedia, attachmentItems, removeReference, clearReferences,
    sendDisabledReason: uploadsBlocked ? (refsLoading ? "素材上传中" : "请删除上传失败的素材后发送") : materialLimitReason,
    attachedDocs,
    mentionMaterials,
    refsLoading,
    selectedSkills,
    clearSkill,
    onUploadReferenceFiles,
    removeAttachedDoc,
    compactInputRef,
    draft,
    setDraft,
    interruptActiveChat,
    canShowHistory,
    activeLiveRun,
    useScrollableHistory: canShowHistory,
    effectiveChatSessionKey,
    viewportRef: bindViewport,
    messagesContentRef,
    expandedInputRef,
    currentProjectId,
    currentFlowId,
    composerMode,
    setComposerMode: selectComposerMode,
    selectedModelId,
    selectModel,
    selectedCapabilityKey,
    selectCapability,
    parameterValues,
    selectParameter,
    composerModels,
    composerModelsLoading, materialCounts,
  };
}
