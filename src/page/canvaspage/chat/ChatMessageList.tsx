// 按消息顺序展示聊天历史，在各轮末尾归拢生成提示，在会话末尾承接发送和思考状态。
import React from "react";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { LiveChatRunRecord } from "@/stores/liveChatRunStore";
import type { ChatMessage, ChatSessionRuntimeState } from "@/stores/chatRuntimeStore";
import { ChatAssistantContent, ChatBubble, getChatBubbleLayout, type ChatBubbleLayout } from "./ChatBubble";
import { ChatTaskDockContext } from "./ChatTaskDockContext";
import { useChatDisclosures } from "./useChatDisclosures";
import { lastAskBoundary } from "./askUserPrompt";
import { MuseActionContext, museActionKey } from "./MuseToolPartCard";
import { isMuseCard } from './museMessageParts';
import { ChatErrorNotice } from "./ChatErrorNotice";
import { ChatConnectionNotice, type ChatConnectionNoticeProps } from "./ChatConnectionNotice";
import { isChatCancellationBlocking, useChatCancellations, type ChatCancellationState } from './chatCancellationState';
import { ChatCancellationNotice } from './ChatCancellationNotice';
import { ChatSubmissionNotice } from './ChatSubmissionNotice';
import { ChatUnconfirmedSubmission } from './ChatUnconfirmedSubmission';
import { ChatAssetAuditContext } from './ChatAssetAuditContext';
import { buildChatAssetAuditIndex } from './chatAssetAuditDisplay';
import { groupChatGenerationHints } from './chatGenerationHints';

type ChatMessageListProps = {
  connection?: ChatConnectionNoticeProps;
  cancellation?: ChatCancellationState;
  historyTop?: React.ReactNode;
  errorNotice?: ChatSessionRuntimeState['errorNotice'];
  messages: ChatMessage[];
  activeRun: LiveChatRunRecord | null;
  sessionKey: string;
  scrollable: boolean;
  viewportRef: React.Ref<HTMLDivElement>;
  contentRef: React.RefObject<HTMLDivElement | null>;
};

// 回看本轮可见回复；审核仅更新素材图标，不单独结束助手等待提示。
function hasChatReply(messages: ChatMessage[], run: LiveChatRunRecord, actions: React.ContextType<typeof MuseActionContext>) {
  for (let index = messages.length - 1; index >= 0; index--) {
    const message = messages[index];
    if (message.role !== 'assistant' || message.runId !== run.runId) continue;
    if (message.notice || message.error) return true;
    const parts = message.parts ?? [];
    for (let offset = parts.length - 1; offset >= 0; offset--) {
      const part = parts[offset];
      if (part.type === 'media.asset_audit') continue;
      if (isMuseCard(part) && part.action_id && actions?.sessionId === run.sessionKey
        && actions.states[museActionKey(run.sessionKey, run.runId, part.action_id)] === 'accepted') return false;
      // 空文本起始帧没有可见内容。正文、工具等完成后仍然可见，不能在 done 前重挂等待行。
      if (part.type !== 'output_text' || part.text.trim()) return true;
    }
  }
  return false;
}

// 按消息来源初始化详情开合，按运行身份展示等待提示和独立的本地提交。
export function ChatMessageList({ messages, activeRun, sessionKey, scrollable, viewportRef, contentRef, historyTop, errorNotice, connection, cancellation: currentCancellation }: ChatMessageListProps) {
  const audits = React.useMemo(() => buildChatAssetAuditIndex(messages), [messages]);
  const bubbleParts = React.useMemo(() => groupChatGenerationHints(messages), [messages]);
  const actions = React.useContext(MuseActionContext);
  const dock = React.useContext(ChatTaskDockContext);
  const disclosureFor = useChatDisclosures(sessionKey, messages);
  const cancellations = useChatCancellations(sessionKey);
  // initial 前用户气泡以 requestId 标识，拿到 runId 后仍命中同一条取消回执。
  const matches = (record: ChatCancellationState, message: ChatMessage) => Boolean(record.runId && message.runId === record.runId)
    || Boolean(record.requestId && (message.id === record.requestId || message.runId === record.requestId || message.submission?.requestId === record.requestId));
  const activeCancellation = currentCancellation ?? cancellations.find(record => Boolean(record.runId && record.runId === activeRun?.runId)
    || Boolean(record.requestId && (record.requestId === activeRun?.requestId || record.requestId === activeRun?.userMessageId)));
  // 本地 accepted 回执会保留，不能用它维持提示；仅匹配当前会话、运行和卡片的 submitting。
  const submitting = actions?.sessionId === sessionKey && messages.some(message =>
    message.parts?.some(part => isMuseCard(part) && part.action_id && message.runId
      && actions.states[museActionKey(sessionKey, message.runId, part.action_id)] === 'submitting'));
  // 只看最后一次发送。缺少 initial 就结束的旧提交可能仍在历史里，不能占用后续轮次的等待行。
  const lastUser = messages.reduce<ChatMessage | undefined>((last, message) => message.role === 'user' ? message : last, undefined);
  const askBoundary = lastAskBoundary(messages);
  const sending = lastUser?.submission?.status === 'sending'
    && !(activeRun?.userMessageId === lastUser.submission.requestId && activeRun.status !== 'running')
    && !cancellations.some(record => matches(record, lastUser));
  // 仅收到 HTTP 响应头时仍在发送。匹配的 initial 绑定真实 runId 后，等待首段回复期间显示正在思考。
  const waiting = sending || submitting ? 'sending'
    : activeRun?.sessionKey === sessionKey && activeRun.status === 'running' && activeRun.runId && !hasChatReply(messages, activeRun, actions)
      ? 'thinking' : null;
  // 只更新本次渲染的布局标记。隐藏行不打断连续回复，用户消息和独立回执会分隔两组回复。
  let previousAssistant: ChatBubbleLayout | undefined;
  const rows = messages.map((message, index) => {
    if (message.role === 'user' && message.submission?.requestId === message.id &&
      (message.submission.status === 'uncertain' || message.submission.status === 'cancel-unknown')) {
      previousAssistant = undefined;
      return { message, layout: null };
    }
    const cancellation = cancellations.find(record => matches(record, message));
    const cancellationNotice = cancellation && !messages.slice(index + 1).some(next => matches(cancellation, next)) ? cancellation : undefined;
    const pendingQuery = connection && message === lastUser && message.submission?.status === 'uncertain' && !message.submission.error;
    const submission = message.submission?.status !== 'sending' && !cancellation && !pendingQuery ? message.submission : undefined;
    const layout = getChatBubbleLayout(message, dock, bubbleParts[index]);
    if (!layout.hidden) {
      if (message.role === 'assistant' && previousAssistant) {
        previousAssistant.joinNext = true;
        layout.joinPrevious = true;
      }
      previousAssistant = message.role === 'assistant' ? layout : undefined;
    }
    if (submission || cancellationNotice) previousAssistant = undefined;
    return { message, layout, cancellation, cancellationNotice, submission };
  });
  const content = (
    <ChatAssetAuditContext.Provider value={audits}>
    <div ref={scrollable ? undefined : contentRef} className="tc-ai-chat__messages overflow-x-hidden flex flex-col gap-5 px-4 pt-4">
      {historyTop}
      {rows.map(({ message, layout, cancellation, cancellationNotice, submission }, index) => !layout
        ? <ChatUnconfirmedSubmission key={message.id} message={message} /> : (
        <React.Fragment key={message.id}>
          {/* 末批增量可能和 done 在同一帧提交，允许正常结束的当前轮播完已记录的渐显。 */}
          <ChatBubble message={message} layout={layout} disclosureFor={disclosureFor} hasLaterUserMessage={index < askBoundary}
            animateText={Boolean(activeRun?.sessionKey === sessionKey && activeRun.runId && message.runId === activeRun.runId
              && (activeRun.status === 'running' || activeRun.status === 'ended'))}
            cancelled={isChatCancellationBlocking(cancellation)} loadingPaused={cancellation?.status === 'cancelled'
              || Boolean(connection && activeRun?.runId && message.runId === activeRun.runId)} />
          {submission ? <ChatSubmissionNotice status={submission.status} error={submission.error} /> : null}
          {cancellationNotice ? <ChatCancellationNotice record={cancellationNotice} /> : null}
        </React.Fragment>
      ))}
      {activeCancellation && !messages.some(message => matches(activeCancellation, message))
        ? <ChatCancellationNotice record={activeCancellation} /> : null}
      {errorNotice && !messages.some(message => message.submission?.error === errorNotice) ? <ChatErrorNotice message={errorNotice} /> : null}
      {/* 独立于消息 key，用户气泡从 requestId 切换为 runId 时在原行更新图标和文字。 */}
      {connection ? <ChatConnectionNotice {...connection} /> : waiting && !isChatCancellationBlocking(activeCancellation) ? (
        <ChatAssistantContent><ChatSubmissionNotice status={waiting} /></ChatAssistantContent>
      ) : null}
    </div>
    </ChatAssetAuditContext.Provider>
  );
  return scrollable ? (
    <ScrollArea viewportRef={viewportRef} className="flex-auto min-h-0 h-full overflow-x-hidden rounded-lg bg-transparent">
      {/* 折叠时由外层维持阅读位置，内层随详情自然伸缩。 */}
      <div ref={contentRef}>{content}</div>
    </ScrollArea>
  ) : content;
}
