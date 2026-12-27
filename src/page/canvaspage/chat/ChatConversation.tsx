// 组合展开态的空状态、历史提示和消息列表；任务片段由原消息持有，当前任务可展示到悬浮宿主。
import React from "react";
import { IconLoader2 } from "@tabler/icons-react";
import type { LiveChatRunRecord } from "@/stores/liveChatRunStore";
import type { ChatMessage, ChatSessionRuntimeState } from "@/stores/chatRuntimeStore";
import { ChatMessageList } from "./ChatMessageList";
import type { ChatConnectionNoticeProps } from './ChatConnectionNotice';
import type { ChatCancellationState } from './chatCancellationState';


type ChatConversationProps = {
  connection?: ChatConnectionNoticeProps;
  cancellation?: ChatCancellationState;
  historyTop?: React.ReactNode;
  errorNotice?: ChatSessionRuntimeState['errorNotice'];
  canShowHistory: boolean;
  activeRun: LiveChatRunRecord | null;
  isEmptyConversation: boolean;
  loading?: boolean;
  useScrollableHistory: boolean;
  messages: ChatMessage[];
  sessionKey: string;
  viewportRef: React.Ref<HTMLDivElement>;
  contentRef: React.RefObject<HTMLDivElement | null>;
};

// 展示历史和会话反馈；没有消息时也保留连接恢复入口及取消回执。
export function ChatConversation({
  connection,
  cancellation,
  canShowHistory,
  activeRun,
  isEmptyConversation,
  loading = false,
  useScrollableHistory,
  messages,
  sessionKey,
  viewportRef,
  contentRef,
  historyTop,
  errorNotice,
}: ChatConversationProps) {
  return (
    <>
      <div id="chat-conversation-panel" role="region" aria-label="对话消息" className="tc-ai-chat__body relative flex-auto min-h-0 flex flex-col gap-4 overflow-x-hidden bg-transparent">
        {canShowHistory && isEmptyConversation && !errorNotice && !cancellation && !connection && (
          <div role={loading ? "status" : undefined} className="flex flex-1 flex-col items-center justify-center gap-3 px-4 pt-4 pb-4 text-center">
            {loading
              ? <IconLoader2 aria-hidden="true" className="size-7 animate-spin text-muted-foreground motion-reduce:animate-none" />
              : <img src={`${import.meta.env.BASE_URL}logo.png`} alt="" aria-hidden="true" className="size-7 rounded-lg object-contain grayscale opacity-40" />}
            <p className="text-sm text-muted-foreground">{loading ? "数据加载中" : "请输入你的创作想法"}</p>
          </div>
        )}
        {canShowHistory && (!isEmptyConversation || errorNotice || cancellation || connection) && (
          <ChatMessageList
            connection={connection}
            cancellation={cancellation}
            historyTop={historyTop}
            errorNotice={errorNotice}
            messages={messages}
            activeRun={activeRun}
            sessionKey={sessionKey}
            scrollable={useScrollableHistory}
            viewportRef={viewportRef}
            contentRef={contentRef}
          />
        )}
      </div>
    </>
  );
}
