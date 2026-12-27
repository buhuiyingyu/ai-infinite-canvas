// 组合展开态输入框、附件预览和工具栏。
import React from "react";
import { SheetFooter } from "@/components/ui/sheet";
import { PanelCard } from "@/components/PanelCard";
import { TextareaField as Textarea } from "@/components/form-fields";
import { useChatFileDrop } from "./useChatFileDrop";

// 首页和画布共用普通回车提交规则；组合输入与修饰键留给编辑器，长按仅拦截换行。
export function handleChatSubmitKey(event: React.KeyboardEvent<HTMLElement>, onSend: () => void) {
  if (event.key !== "Enter" || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey
    || event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
  event.preventDefault();
  if (!event.repeat) onSend();
}

type ChatComposerProps = {
  editor?: React.ReactNode;
  shellClassName: string;
  inputRef?: React.RefObject<HTMLTextAreaElement | null>;
  skillToken: React.ReactNode;
  attachments: React.ReactNode;
  toolbar: React.ReactNode;
  placeholder: string;
  draft: string;
  onDraftChange: (value: string) => void;
  disabled?: boolean;
  mentionMenu?: React.ReactNode;
  onCursorChange?: (element: HTMLTextAreaElement) => void;
  onInputKeyDown?: (event: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  onInputBlur?: () => void;
  onDropFiles?: (files: File[]) => void;
};

// 组合附件、编辑器与工具栏；默认浅灰底与灰边，可编辑聚焦时切换白底粉边，禁用时保持默认色，首页沿用自身外框样式。
export function ChatComposer({
  editor,
  shellClassName,
  inputRef,
  skillToken,
  attachments,
  toolbar,
  placeholder,
  draft,
  onDraftChange,
  disabled,
  mentionMenu,
  onCursorChange,
  onInputKeyDown,
  onInputBlur,
  onDropFiles,
}: ChatComposerProps) {
  // 首页卡片自行接收文件，画布未提供回调时交给外层抽屉。
  const { isDragOver, dropHandlers } = useChatFileDrop(
    "composer", Boolean(disabled), onDropFiles && (files => onDropFiles(Array.from(files))),
  );

  return (
    <SheetFooter className={shellClassName} data-input-disabled={disabled || undefined}>
      {attachments}
      <PanelCard
        className={`tc-ai-chat__composer relative w-full gap-0 bg-[#F7F9FC] ring-[#E4E8EE] ${disabled ? '' : 'focus-within:bg-white focus-within:ring-1 focus-within:ring-[#FF4F8E]'}`}
        padding="compact"
        {...dropHandlers}
      >
        {isDragOver && !disabled && <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-[inherit] border-2 border-dashed border-primary bg-background/90 text-sm font-medium text-primary">松开以上传素材</div>}
        {/* 使用最小宽度为 0 的单列，避免长 Skill 的固有宽度撑大自动列，导致省略号失效。 */}
        <div className="grid min-w-0 grid-cols-1 gap-2">
          {skillToken}
          {editor ?? <div className="relative">
            {mentionMenu}
            <Textarea
              ref={inputRef}
              rows={3}
              aria-label="创作需求"
              placeholder={placeholder}
              value={draft}
              disabled={disabled}
              onChange={(event: React.ChangeEvent<HTMLTextAreaElement>) => {
                onDraftChange(event.currentTarget.value);
                onCursorChange?.(event.currentTarget);
              }}
              onSelect={(event: React.SyntheticEvent<HTMLTextAreaElement>) => onCursorChange?.(event.currentTarget)}
              onKeyDown={onInputKeyDown}
              onBlur={onInputBlur}
              className="tc-ai-chat__input text-sm md:text-sm min-h-24 max-h-48 w-full resize-none border-0 bg-transparent px-0 py-2 shadow-none focus-visible:border-transparent focus-visible:ring-0 disabled:text-muted-foreground disabled:opacity-100"
            />
          </div>}
        </div>
        {toolbar}
      </PanelCard>
    </SheetFooter>
  );
}
