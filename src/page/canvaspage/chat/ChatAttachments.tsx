// 展示聊天参考素材、文档附件及本地上传入口。
import React from "react";
import { ChatReferenceChip, ChatReferenceName } from "./ChatReferenceChip";
import { Button as ActionIcon } from "@/components/AppButton";
import { Hint as Tooltip } from "@/components/ui/hint";
import { IconBook2, IconUpload, IconX } from "@tabler/icons-react";
import { cn } from "cn";
import type { AttachedDoc } from "./attachedDocs";
import { ChatTooltip } from "./ChatSkillToken";
import { ChatEntityChip } from './ChatEntityChip';
import type { ChatAuditResult } from './chatAssetRegistration';

export type ChatReferenceMediaKind = "image" | "video" | "audio" | "text" | "entity";
export type ChatReferenceMedia = {
  key: string;
  // 仅用于浏览器会话排序；异步完成沿用加入时的序号，不进入节点、museRefs 或 museAssets。
  addedOrder?: number;
  kind: ChatReferenceMediaKind;
  url?: string | null;
  label: string;
  nodeId?: string;
  assetId?: string;
  storageUrl?: string;
  isAssetRegistered?: boolean;
  thumbnailUrl?: string | null;
  canvasGraph?: unknown;
  textContent?: string;
  uploadResult?: import('@/api/mediaUpload').MediaUploadResultItem;
  auditViews?: import('../canvasContent').CanvasEntityImage[];
  // 仅传递按约定优先级读取的分类供预览排版，不写入接口或结果对象。
  entityFunctionType?: import('../canvasContent').CanvasResult['function_type'];
};

// 仅用于浏览器展示；上传状态和本地预览不写入 ChatReferenceMedia 的发送数据。
export type ChatAttachmentItem = ChatReferenceMedia & {
  // 当前展示结果的真实身份及本轮审核结论；null 表示未确认，仅由会话 SSE 派生。
  resultId?: string;
  auditPassed?: boolean | null;
  uploadStatus?: 'uploading' | 'failed';
  error?: string;
  auditStatus?: 'PROCESSING' | 'SUCCESS' | 'FAILED';
  auditError?: string;
};

type ChatUploadButtonProps = {
  icon?: React.ReactNode;
  disabled: boolean;
  onChooseFiles: () => void;
};

// 直接打开文件选择器，可由首页替换装饰图标；会话锁定时禁用，已有上传任务不阻止继续选择文件。
export function ChatUploadButton({ disabled, onChooseFiles, icon }: ChatUploadButtonProps) {
  return (
    <ChatTooltip content="本地上传">
      <ActionIcon
        type="button"
        variant="ghost"
        aria-label="本地上传"
        disabled={disabled}
        onClick={onChooseFiles}
        size="icon"
        className="tc-ai-chat__attach w-8.5"
      >
        {icon ?? <IconUpload className="opacity-88" size={16} />}
      </ActionIcon>
    </ChatTooltip>
  );
}

// 仅在首页或 AI 输入区可编辑时显示清空按钮，操作范围限于草稿引用。
export function ClearChatReferencesButton({ disabled, onClear }: { disabled?: boolean; onClear: () => void }) {
  if (disabled) return null;
  return <Tooltip content="清空所有引用">
    <ActionIcon type="button" variant="ghost" size="icon" className="size-9.5 shrink-0 text-muted-foreground"
      aria-label="清空所有引用" onClick={onClear}>
      <IconX className="size-4" aria-hidden />
    </ActionIcon>
  </Tooltip>;
}

// 编辑区和历史消息共用静态素材条及 Entity 卡片样式，不挂载内容或名称浮层。
export function ReferenceMediaStrip({ items, disabled, className, onRemove, inline = false, card = false, trailing, auditByUrl }: {
  items: ChatAttachmentItem[];
  disabled?: boolean;
  className?: string;
  inline?: boolean;
  card?: boolean;
  trailing?: React.ReactNode;
  auditByUrl?: Record<string, ChatAuditResult>;
  onRemove?: (key: string) => void;
}) {
  const Container = inline ? 'span' : 'div';
  if (!items.length) return null;
  return <Container className={cn("tc-ai-chat__refs min-w-0 flex-wrap items-start gap-2",
      inline ? "inline-flex max-w-full align-middle whitespace-normal text-foreground" : "flex w-full p-1", className)} aria-label={inline ? "引用素材" : "会话素材"}>
      {items.map(item => card && item.kind === 'entity' && auditByUrl
        ? <ChatEntityChip key={item.key} item={item} auditByUrl={auditByUrl} disabled={disabled}
            onRemove={!disabled && onRemove ? () => onRemove(item.key) : undefined} />
        : <ChatReferenceChip key={item.key} item={item} disabled={disabled} inline={inline} card={card}
            onRemove={!disabled && onRemove ? () => onRemove(item.key) : undefined} />)}
      {trailing}
    </Container>;
}

// 静态展示待发送文档名称、类型和尾部操作，不弹名称提示；输入锁定时隐藏文档移除按钮。
export function AttachedDocsStrip({
  docs,
  onRemove,
  disabled,
  trailing,
}: {
  docs: readonly AttachedDoc[];
  onRemove: (docId: string) => void;
  disabled?: boolean;
  trailing?: React.ReactNode;
}) {
  if (!docs.length) return null;
  return (
    <div className="w-fit max-w-full m-0 flex gap-2 mt-2 items-center flex-wrap">
      {docs.map((doc) => {
        return (
          <div
            key={doc.id}
            className="tc-ai-chat__attached-doc relative inline-flex items-center gap-1.5 border border-border rounded-lg bg-muted max-w-60"
          >
              <div className="inline-flex items-center gap-1.5 min-w-0" aria-label={doc.name}>
                <IconBook2 className="flex-none opacity-85" size={14} />
                <span
                  className="text-xs leading-normal text-foreground overflow-hidden text-ellipsis whitespace-nowrap max-w-40"
                >
                  <ChatReferenceName name={doc.name} />
                </span>
                <span className="tc-ai-chat__attached-doc-meta text-xs leading-normal rounded-lg bg-muted text-foreground flex-none">
                  {doc.kind.toUpperCase()}
                </span>
              </div>
            {!disabled && <ActionIcon
              size="icon"
              variant="ghost"
              aria-label={"移除附件"}
              onClick={() => onRemove(doc.id)}
            >
              <IconX size={12} />
            </ActionIcon>}
          </div>
        );
      })}
      {trailing}
    </div>
  );
}
