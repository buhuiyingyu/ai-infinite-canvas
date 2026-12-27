// 组合 AI 对话的展开、折叠、输入与消息界面。
import { Button as UiButton } from "@/components/AppButton";
import React from "react";
import { IconArrowUp, IconPaperclip } from '@tabler/icons-react';
import "./aiChatEntry.less";
import { MuseActionContext } from './MuseToolPartCard';
import { ChatDisclosureContext, type ChatDisclosureState } from './useChatDisclosures';

import { AttachedDocsStrip, ChatUploadButton, ClearChatReferencesButton, ReferenceMediaStrip } from "./ChatAttachments";
import { ChatCompactEntry } from "./ChatCompactEntry";
import { ChatComposer, handleChatSubmitKey } from "./ChatComposer";
import { ChatDialogSurface } from "./ChatDialogSurface";
import { ChatComposerToolbar } from "./ChatComposerToolbar";
import CanvasSkillMenu from '../panels/CanvasSkillMenu';
import { ChatConversation } from "./ChatConversation";
import { ChatTaskWorkspace } from './ChatTaskWorkspace';
import { ChatSessionHeader } from './ChatSessionHeader';
import { useChatSkillController } from './useChatSkillController';
import { ChatReferenceEditor } from "./ChatReferenceEditor";
import type { useCanvasChatSession } from "./useCanvasChatSession";
import { useAiChatDialogController } from "./useAiChatDialogController";
import { useHomeChatEntryStore } from '@/stores/homeChatEntryStore';

export type { ChatMessage } from "@/stores/chatRuntimeStore";

// 组合会话界面，连接重试独立于发送和停止操作；收起抽屉保留原轮恢复流程。
export default function AiChatDialog({ className, sessions }: { className?: string; sessions: ReturnType<typeof useCanvasChatSession> }) {
  const controller = useAiChatDialogController(sessions);
  const disclosureState = React.useState<ChatDisclosureState>({ choices: {} });
  const [skillOpen, setSkillOpen] = React.useState(false);
  const { pickSkill } = useChatSkillController(controller);
  const {
    sessionsLoading, transitioning,
    historyPages, historyLoading,
    actionStates, submitMuseAction,
    mode, setMode, fileInputRef, onResizeHandlePointerDown,
    isCompact, collapseChat, expandChat, showDockedBubble,
    pendingAskUser, isSessionSending, showStopButton, isCancellationPending,
    interruptActiveChat, canSendMessage, send, visibleMessages,
    attachmentItems, removeReference, clearReferences, sendDisabledReason,
    attachedDocs, onUploadReferenceFiles, removeAttachedDoc,
    compactInputRef, draft, setDraft,
    canShowHistory, activeLiveRun, useScrollableHistory, effectiveChatSessionKey,
    viewportRef, messagesContentRef, expandedInputRef,
    composerMode, setComposerMode, selectedModelId, selectModel,
    selectedCapabilityKey, selectCapability, parameterValues, selectParameter,
    composerModels,
    composerModelsLoading, materialCounts,
  } = controller;
  const homeEntry = useHomeChatEntryStore(state => state.entry);
  const isHomeEntry = homeEntry?.sessionId === effectiveChatSessionKey && homeEntry.projectId === controller.currentProjectId && homeEntry.flowId === controller.currentFlowId;
  React.useEffect(() => {
    if (isHomeEntry) setMode('expanded');
  }, [isHomeEntry, setMode]);

  const isEmptyConversation = visibleMessages.length === 0 && !pendingAskUser;
  const composerPlaceholder = pendingAskUser
    ? "输入新需求，或在卡片中回答"
    : "请输入你的设计需求";
  const composerLocked = !effectiveChatSessionKey || isSessionSending || transitioning;
  // 运行中仍可添加草稿素材，删除入口则随正文一起锁定。
  const materialsLocked = !effectiveChatSessionKey || transitioning;
  const [stoppingSessionId, setStoppingSessionId] = React.useState<string | null>(null);
  const stopping = stoppingSessionId === effectiveChatSessionKey || isCancellationPending;
  const clearReferencesButton = <ClearChatReferencesButton disabled={composerLocked} onClear={clearReferences} />;
  const materialPreview = <ReferenceMediaStrip card items={attachmentItems} auditByUrl={controller.auditByUrl}
    trailing={!attachedDocs.length ? clearReferencesButton : undefined} onRemove={removeReference} disabled={composerLocked} />;
  const documentPreview = (
    <AttachedDocsStrip docs={attachedDocs} trailing={clearReferencesButton} onRemove={removeAttachedDoc} disabled={composerLocked} />
  );
  // 普通提交沿用原会话发送入口，追问仍只在问答卡中提交。
  const onPrimaryAction = () => { if (canSendMessage) void send(); };
  // 候选菜单先处理 Enter；普通 Enter 发送，输入法确认及带修饰键的 Enter 保留编辑器原行为。
  const onComposerKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (!event.defaultPrevented) handleChatSubmitKey(event, onPrimaryAction);
  };
  // 仅停止当前仍可停止的操作；失败后沿用消息回执重试，旧回执不清理新会话按钮。
  const onStop = async () => {
    if (!effectiveChatSessionKey || !showStopButton || stopping) return;
    const sessionKey = effectiveChatSessionKey;
    setStoppingSessionId(sessionKey);
    try { await interruptActiveChat(); }
    finally { setStoppingSessionId(current => current === sessionKey ? null : current); }
  };
  // 两个布局共用按钮锁；工具卡提交中的额外限制只作用于按钮，回车仍检查会话发送条件。
  const sendActions = {
    sending: showStopButton,
    stopping,
    canSend: canSendMessage && !Object.values(actionStates).includes("submitting"),
    sendDisabledReason,
    onSend: onPrimaryAction,
    onStop,
  };
  const composerShellClassName = "tc-ai-chat__composer-shell flex flex-col items-stretch gap-2 min-w-0 w-full";

  const uploadButton = (
    <ChatUploadButton
      icon={<IconPaperclip size={16} aria-hidden />}
      disabled={materialsLocked}
      onChooseFiles={() => fileInputRef.current?.click()}
    />
  );

  return (
    <MuseActionContext.Provider value={{ sessionId: effectiveChatSessionKey, activeRunId: controller.recoveryState.activeRun?.runId,
      busy: isSessionSending || transitioning, states: actionStates, submit: submitMuseAction }}>
      <ChatDialogSurface
        className={className}
        mode={mode}
        isCompact={isCompact}
        showDockedBubble={showDockedBubble}
        expandChat={expandChat}
        collapseChat={collapseChat}
        onResizeHandlePointerDown={onResizeHandlePointerDown}
        fileInputRef={fileInputRef}
        onUploadReferenceFiles={onUploadReferenceFiles}
        materialsLocked={materialsLocked}
      >
        {isCompact ? (
          <ChatCompactEntry
            showDockedBubble={showDockedBubble}
            {...sendActions}
            disabled={composerLocked}
            referencePreview={materialPreview}
            documentPreview={documentPreview}
            composerShellClassName={composerShellClassName}
            uploadButton={uploadButton}
            skillToken={null}
            compactInputRef={compactInputRef}
            composerPlaceholder={composerPlaceholder}
            draft={draft}
            onDraftChange={setDraft}
            onFocus={() => {
              if (mode !== "compact") return;
              setMode("expanded");
            }}
            onExpand={expandChat}
            onInputKeyDown={onComposerKeyDown}
          />
        ) : (
          <>
            <ChatSessionHeader />
            <ChatTaskWorkspace key={effectiveChatSessionKey} messages={visibleMessages} conversation={
              <ChatDisclosureContext.Provider value={disclosureState}>
                <ChatConversation
                  connection={controller.connection}
                  cancellation={controller.currentCancellation}
                  errorNotice={controller.errorNotice}
                  historyTop={historyPages.hasMore ? <UiButton variant="ghost" size="sm" className="hover:bg-transparent dark:hover:bg-transparent" disabled={historyPages.loading} onClick={() => void historyPages.loadOlder()}>{historyPages.loading ? "正在加载更早消息…" : "加载更早消息"}</UiButton> : null}
                  canShowHistory={canShowHistory}
                  activeRun={activeLiveRun}
                  isEmptyConversation={isEmptyConversation}
                  loading={sessionsLoading || transitioning || historyLoading}
                  useScrollableHistory={useScrollableHistory}
                  messages={visibleMessages}
                  sessionKey={effectiveChatSessionKey}
                  viewportRef={viewportRef}
                  contentRef={messagesContentRef}
                />
              </ChatDisclosureContext.Provider>
            } composer={
              <ChatComposer
                editor={<ChatReferenceEditor key={effectiveChatSessionKey} sessionId={effectiveChatSessionKey} focusRef={expandedInputRef} materials={controller.mentionMaterials}
                  disabled={composerLocked} placeholder={composerPlaceholder} mode={composerMode} onPickSkill={pickSkill} onOpenSkillPicker={() => setSkillOpen(true)} onInputKeyDown={onComposerKeyDown} />}
                shellClassName={composerShellClassName}
                disabled={composerLocked}
                skillToken={null}
                attachments={<>{materialPreview}{documentPreview}</>}
                toolbar={
                  <ChatComposerToolbar
                    afterModeActions={<CanvasSkillMenu open={skillOpen} onOpenChange={setSkillOpen} composerLocked={composerLocked} />}
                    sendIcon={<IconArrowUp className="size-[18px]" size={18} aria-hidden />}
                    uploadButton={uploadButton}
                    mode={composerMode}
                    onModeChange={setComposerMode}
                    modeDisabled={composerLocked}
                    {...sendActions}
                    model={selectedModelId}
                    models={composerModels} materialCounts={materialCounts}
                    modelsLoading={composerModelsLoading}
                    onModelChange={selectModel}
                    capabilityKey={selectedCapabilityKey}
                    onCapabilityChange={selectCapability}
                    parameterValues={parameterValues}
                    onParameterChange={selectParameter}
                  />
                }
                placeholder={composerPlaceholder}
                draft={draft}
                onDraftChange={setDraft}
              />
            } />
          </>
        )}
      </ChatDialogSurface>
    </MuseActionContext.Provider>
  );
}
