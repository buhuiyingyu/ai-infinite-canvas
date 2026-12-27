// 展示 AI 对话折叠图标与紧凑输入，并将交互交给会话协调层。
import React from "react";
import { Button as UiButton } from "@/components/AppButton";
import { Button as ActionIcon } from "@/components/AppButton";
import { TextareaField as Textarea } from "@/components/form-fields";
import { PanelCard } from "@/components/PanelCard";
import { Tooltip as EntryTooltip, TooltipContent, TooltipProvider } from "@/components/ui/tooltip";
import { IconChevronUp } from "@tabler/icons-react";
import { ChatTooltip } from "./ChatSkillToken";
import { ChatSendButton } from "./ChatSendButton";

type ChatCompactEntryProps = {
  showDockedBubble: boolean;
  sending: boolean;
  stopping: boolean;
  disabled?: boolean;
  referencePreview: React.ReactNode;
  documentPreview: React.ReactNode;
  composerShellClassName: string;
  uploadButton: React.ReactNode;
  skillToken: React.ReactNode;
  compactInputRef: React.RefObject<HTMLTextAreaElement | null>;
  composerPlaceholder: string;
  draft: string;
  canSend: boolean;
  sendDisabledReason?: string;
  onDraftChange: (value: string) => void;
  onFocus: () => void;
  onExpand: () => void;
  onSend: () => void;
  onStop: () => void;
  onInputKeyDown?: (event: React.KeyboardEvent<HTMLElement>) => void;
};

// 展示折叠品牌入口与紧凑输入；40px Logo 居中，状态圆点压在其右上圆角，发送／停止按钮与展开态共用。
export function ChatCompactEntry({
  showDockedBubble,
  sending,
  stopping,
  disabled = false,
  referencePreview,
  documentPreview,
  composerShellClassName,
  uploadButton,
  skillToken,
  compactInputRef,
  composerPlaceholder,
  draft,
  canSend,
  sendDisabledReason,
  onDraftChange,
  onFocus,
  onExpand,
  onSend,
  onStop,
  onInputKeyDown,
}: ChatCompactEntryProps) {
  return (
    <>
      {showDockedBubble ? (
        <TooltipProvider delay={300}>
          <img
            className="tc-ai-chat__bubble-logo cursor-pointer size-10 object-contain block pointer-events-auto"
            src={`${import.meta.env.BASE_URL}logo.png`}
            alt={"展开 AI 对话"}
            role="button"
            tabIndex={0}
            aria-expanded={false}
            draggable={false}
            onClick={onExpand}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onExpand();
              }
            }}
          />
          {sending && (
            // 40px 图标在 48×46px 卡片内居中；圆心相对图标右上角向左、向下各内缩 3px，压住圆角且不拦截展开操作。
            <span
              className="tc-ai-chat__bubble-status absolute top-[6px] right-[7px] translate-x-1/2 -translate-y-1/2 size-2.5 rounded-full bg-red-500 shadow-sm pointer-events-none"
              aria-hidden="true"
            />
          )}
          <EntryTooltip>
            <TooltipContent
              side="left"
              sideOffset={12}
              className="ai-chat-entry-tooltip rounded-lg text-xs leading-4.5 whitespace-nowrap shadow-sm"
            >
              {sending
                ? "AI 对话中…点击展开"
                : "展开 AI 对话"}
            </TooltipContent>
          </EntryTooltip>
        </TooltipProvider>
      ) : (
        <>
          {referencePreview}
          {documentPreview}
          <div
            className="tc-ai-chat__compact-row w-full flex justify-between items-center gap-2.5 flex-nowrap"
          >
            <UiButton
              variant="ghost"
              type="button"
              className="tc-ai-chat__title-button m-0 cursor-pointer inline-flex items-center justify-start"
              aria-label={"展开对话"}
              onClick={onExpand}
            >
              <div className="tc-ai-chat__title-group tc-ai-chat__compact-left w-full rounded-lg flex gap-2.5 items-center flex-nowrap">
                <img
                  className="tc-ai-chat__title-logo w-5.5 h-5.5 object-contain block pointer-events-none"
                  src={`${import.meta.env.BASE_URL}logo.png`}
                  alt=""
                  aria-hidden="true"
                />
                <span className="tc-ai-chat__title text-sm font-bold">
                  {"AI 对话"}
                </span>
              </div>
            </UiButton>
            <div className={composerShellClassName}>
              <PanelCard
                className="tc-ai-chat__composer flex-auto min-w-0 w-full"
                padding="compact"
              >
                <div className="w-full min-w-0 flex gap-2.5 items-center flex-nowrap">
                  <div className="flex items-center gap-2.5 flex-none min-w-0">
                    {uploadButton}
                  </div>
                  <div className="flex flex-col items-stretch gap-1.5 flex-1 min-w-0">
                    {skillToken}
                    <Textarea
                      ref={compactInputRef}
                      rows={1}
                      placeholder={composerPlaceholder}
                      value={draft}
                      disabled={disabled}
                      onChange={(
                        e: React.ChangeEvent<HTMLTextAreaElement>,
                      ) => onDraftChange(e.currentTarget.value)}
                      onKeyDown={onInputKeyDown}
                      onFocus={onFocus}
                      className="tc-ai-chat__input text-sm md:text-sm flex-auto min-w-0 w-full disabled:text-muted-foreground disabled:opacity-100 disabled:ring-0 disabled:border-border"
                    />
                  </div>
                  <div className="flex items-end justify-end flex-none">
                    <ChatSendButton
                      sending={sending}
                      stopping={stopping}
                      canSend={canSend}
                      sendDisabledReason={sendDisabledReason}
                      onSend={onSend}
                      onStop={onStop}
                    />
                  </div>
                </div>
              </PanelCard>
            </div>
            <div className="tc-ai-chat__compact-right flex-none flex gap-1.5 items-center flex-nowrap">
              <ChatTooltip content={"展开"}>
                <ActionIcon
                  variant="ghost"
                  aria-label="展开"
                  onClick={onExpand}
                  size="icon"
                  className="w-8.5"
                >
                  <IconChevronUp className="opacity-88" size={16} />
                </ActionIcon>
              </ChatTooltip>

            </div>
          </div>
        </>
      )}
    </>
  );
}
