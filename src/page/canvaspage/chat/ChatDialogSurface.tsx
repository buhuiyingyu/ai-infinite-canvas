// 管理聊天抽屉与折叠入口的外壳、拖宽热区和文件接收边界。
import { Button as UiButton } from "@/components/AppButton";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { cn } from "cn";
import React from "react";
import { CHAT_MEDIA_UPLOAD_POLICY } from '@/lib/assets/mediaUploadPolicies';
import { getMediaUploadAccept } from '@/lib/assets/mediaValidation';
import { PANEL_WIDTH_DEFAULT } from './chatPanelLayout';
import type { useAiChatDialogController } from "./useAiChatDialogController";
import { useChatFileDrop } from "./useChatFileDrop";

type ChatDialogSurfaceProps = Pick<ReturnType<typeof useAiChatDialogController>,
  "mode" | "isCompact" | "showDockedBubble" | "expandChat" | "collapseChat"
  | "onResizeHandlePointerDown" | "fileInputRef" | "onUploadReferenceFiles"
> & {
  className?: string;
  materialsLocked: boolean;
  children: React.ReactNode;
};

// 两种模式共享同一文件输入引用；仅展开时挂载左侧非模态抽屉与拖宽手柄。
export function ChatDialogSurface({
  className, mode, isCompact, showDockedBubble, expandChat, collapseChat,
  onResizeHandlePointerDown, fileInputRef, onUploadReferenceFiles, materialsLocked, children,
}: ChatDialogSurfaceProps) {
  const { isDragOver, dropHandlers } = useChatFileDrop("dialog", materialsLocked, onUploadReferenceFiles);
  const rootClassName = [
    "tc-ai-chat fixed z-30 pointer-events-auto isolate box-border",
    showDockedBubble ? "w-12" : "",
    // 用投影分隔画布与悬浮面板；内容卡片单独裁切，保留外侧拖宽热区。
    !isCompact ? "max-w-none data-[side=left]:sm:max-w-none rounded-[20px] border-0 data-[side=left]:border-0 shadow-[0_8px_32px_rgba(15,23,42,0.12)]" : "",
    `tc-ai-chat--${mode}`,
    "tc-ai-chat--dock-left",
    isDragOver ? "tc-ai-chat--drag-over" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");
  const ChatSurface = isCompact ? "div" : SheetContent;

  return (
    <Sheet
      open={!isCompact}
      modal={false}
      disablePointerDismissal
      onOpenChange={(open) => {
        if (!open) collapseChat();
      }}
    >
      <ChatSurface
        {...(!isCompact
          ? {
              side: "left" as const,
              showOverlay: false,
              initialFocus: false,
              finalFocus: false,
              "aria-label": "AI 对话",
              // 顶部避让画布导航，左右及底部至少留 16px；高度随可视区域变化。
              style: {
                left: 16,
                top: 48,
                right: "auto",
                bottom: 16,
                width: `var(--tc-ai-chat-panel-width, ${PANEL_WIDTH_DEFAULT}px)`,
                maxWidth: "calc(100vw - 32px)",
                height: "calc(100dvh - 64px)",
              },
            }
          : {})}
        className={rootClassName}
        data-ux-floating
        {...dropHandlers}
      >
        <input
          ref={fileInputRef}
          className="hidden"
          type="file"
          accept={getMediaUploadAccept(CHAT_MEDIA_UPLOAD_POLICY)}
          multiple
          onChange={(e) => void onUploadReferenceFiles(e.currentTarget.files)}
        />
        {mode === "expanded" && (
          <div
            className="tc-ai-chat__resize-handle absolute right-[-3px] top-0 bottom-0 w-1.5 z-[4] bg-transparent"
            role="separator"
            aria-orientation="vertical"
            aria-label={"拖拽改变面板宽度"}
            onPointerDown={onResizeHandlePointerDown}
          />
        )}
        <div
          className={cn(
            "tc-ai-chat__card @container/chat-drawer relative flex min-h-0 h-full w-full flex-col bg-popover",
            // 折叠 Logo 上浮和阴影需要溢出显示；输入区及展开抽屉仍裁切内容。
            showDockedBubble ? "overflow-visible" : "overflow-hidden",
            !isCompact && "rounded-[inherit]",
            showDockedBubble
              ? "items-center justify-center p-0 bg-transparent"
              : isCompact && "p-4",
          )}
        >
          {!showDockedBubble && (
            <UiButton
              variant="ghost"
              type="button"
              className="tc-ai-chat__handle absolute top-1.5 left-[50%] w-16 flex items-center justify-center cursor-pointer opacity-0 pointer-events-none"
              aria-label={"展开对话"}
              title={"点击展开"}
              onClick={expandChat}
            >
              <span className="tc-ai-chat__handle-pill block w-8 h-1.5 rounded-lg bg-muted border-0 shadow-sm" />
            </UiButton>
          )}
          {children}
        </div>
      </ChatSurface>
    </Sheet>
  );
}
