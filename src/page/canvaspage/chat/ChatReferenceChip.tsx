// 展示单个会话素材的缩略图、名称、上传与审核状态及独立删除按钮。
import { Button } from "@/components/AppButton";
import {
  IconAlertCircle,
  IconLoader2,
  IconPlayerPlayFilled,
  IconShieldX,
  IconX,
} from "@tabler/icons-react";
import { cn } from "cn";
import { Hint } from '@/components/ui/hint';
import { FaceAuditIcon } from '@/page/components/FaceAuditIcon';
import { CanvasNodeKindIcon } from '../nodes/CanvasNodeTypeIcon';
import type { ChatAttachmentItem } from "./ChatAttachments";
import './chatReferenceEditor.less';

// 名称整体受可用宽度约束；短编号优先保留，纯数字或超长编号也必须省略，避免挤占审核及删除区。
export function ChatReferenceName({ name }: { name: string }) {
  const suffix = name.match(/(\d+(?:（\d+）)?)$/)?.[0] ?? '';
  return <span className="inline-flex min-w-0 max-w-24 overflow-hidden"><span className="min-w-0 truncate">{suffix ? name.slice(0, -suffix.length) : name}</span>{suffix && <span className="max-w-full shrink-0 truncate">{suffix}</span>}</span>;
}

// 素材条、消息引用与编辑器标签共用审核图标和提示，只展示已有结果，不触发审核。
export function ChatReferenceAuditIcon({ status, error, className }: {
  status?: ChatAttachmentItem['auditStatus']; error?: string; className?: string;
}) {
  if (!status) return null;
  const tip = status === 'SUCCESS' ? '人脸审核通过' : status === 'PROCESSING' ? '人脸审核中'
    : `人脸审核失败：${error || '素材审核失败'}`;
  return <Hint content={tip}>
    <span role="img" aria-label={tip} tabIndex={0}
      className={cn('grid size-6 shrink-0 place-items-center rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        status === 'FAILED' ? 'text-destructive' : 'text-primary', className)}>
      {status === 'SUCCESS' ? <FaceAuditIcon size={16} aria-hidden />
        : status === 'FAILED' ? <IconShieldX size={16} aria-hidden />
          : <IconLoader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden />}
    </span>
  </Hint>;
}

// 会话回执图标优先使用本轮展示结论；不改登记标记，其他入口继续沿用自身审核展示。
export function ChatReferenceChip({
  item,
  disabled,
  onRemove,
  inline = false,
  card = false,
  thumbnailOnly = false,
}: {
  item: ChatAttachmentItem;
  disabled?: boolean;
  onRemove?: () => void;
  inline?: boolean;
  card?: boolean;
  thumbnailOnly?: boolean;
}) {
  const loading = item.uploadStatus === "uploading";
  // 引用区卡片统一淡紫底色；Entity 缩略图占位及历史叠放方卡保留各自样式。
  const entityCard = card && item.kind === 'entity';
  const namedEntityCard = entityCard && !thumbnailOnly;
  const failed = item.uploadStatus === 'failed' || Boolean(item.error);
  const auditStatus = failed ? undefined : item.auditPassed !== undefined
    ? item.auditPassed === true ? 'SUCCESS' : item.auditPassed === false ? 'FAILED' : undefined
    : item.isAssetRegistered === true ? 'SUCCESS' : item.auditStatus;
  // 新审核回执只改变角标，上传失败及既有入口的错误边框保持原规则。
  const referenceError = failed || (item.auditPassed === undefined && auditStatus === 'FAILED');
  const Container = inline ? 'span' : 'div';
  const thumbnail = item.kind === 'entity' ? item.thumbnailUrl : ['image', 'video'].includes(item.kind)
    ? item.thumbnailUrl || (item.kind !== 'video' ? item.url : undefined) : undefined;
  // 素材卡状态图标随缩略图定位，行内胶囊独立占位；不放进 aria-hidden 容器，保留键盘聚焦和错误提示。
  const statusIcon = failed ? <Hint content={item.error || '上传失败'}>
    <span role="img" aria-label={`上传失败：${item.error || '原因未知'}`} tabIndex={0}
      className={cn('grid size-6 shrink-0 place-items-center rounded-sm text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        inline && !card ? 'size-4' : 'absolute',
        card ? 'bottom-0 right-0' : inline ? '' : onRemove ? 'top-0 right-6' : 'top-0 right-0')}>
      <IconAlertCircle size={16} aria-hidden />
    </span>
  </Hint> : <ChatReferenceAuditIcon status={auditStatus} error={item.auditError}
    className={cn(inline && !card ? 'size-4' : 'absolute', card ? 'bottom-0 right-0 place-items-end' : inline ? '' : onRemove ? 'top-0 right-6' : 'top-0 right-0')} />;
  return (
    <Container
      data-reference-kind={inline && !card ? item.kind : undefined}
      data-reference-error={inline && !card && referenceError ? true : undefined}
      className={cn(
        inline && !card ? 'chat-reference-token chat-reference-token--message'
          : ['group/material relative flex min-w-0 max-w-full shrink-0 cursor-default flex-col rounded-md border',
            card ? namedEntityCard ? 'h-9.5 max-w-44 bg-[#f7f5ff]' : thumbnailOnly ? 'size-9.5 bg-muted' : 'size-9.5 bg-[#f7f5ff]' : 'w-[100px] bg-muted/50'],
        referenceError ? "border-destructive" : card && thumbnailOnly ? 'border-white' : entityCard ? 'border-[#e9e3fa]' : "border-border",
        card && thumbnailOnly && 'border-2 text-foreground',
      )}
    >
      <span
        data-chat-reference={item.key}
        className={cn(
          inline && !card ? 'chat-reference-token__content'
            : ['flex w-full min-w-0 max-w-full cursor-default items-center rounded-md border-0 p-0 text-xs',
              card ? namedEntityCard ? 'h-full gap-1.5 pr-4' : 'h-full justify-center' : 'h-6 gap-0',
              !card && (onRemove && (failed || auditStatus) ? 'pr-12' : onRemove ? 'pr-6' : failed || auditStatus ? 'pr-6' : '')],
        )}
        aria-label={`素材：${item.label}`}
      >
        <span
          className={inline && !card ? 'chat-reference-token__thumbnail' : cn('relative shrink-0 rounded-md', entityCard ? 'bg-[#eee9fc]' : card && !thumbnailOnly ? 'bg-[#f7f5ff]' : 'bg-muted', card ? 'grid place-items-center' : 'size-6',
            card && (namedEntityCard ? 'size-9' : 'size-full'), (card || item.kind !== 'entity') && 'overflow-hidden')}
          aria-hidden={card ? undefined : true}
        >
          {thumbnail ? (
            <img
              src={thumbnail}
              alt=""
              draggable={false}
              // 带名称的 Entity 图片使用确定尺寸；历史方卡填满扣除边框后的内部空间。
              className={inline && !card ? undefined : cn('rounded-md object-cover', namedEntityCard ? 'block size-9 min-h-0 min-w-0 max-h-full max-w-full' : 'size-full')}
            />
          ) : (
            <CanvasNodeKindIcon kind={item.kind} className={card || inline ? undefined : 'm-1'} size={card ? 18 : 16} />
          )}
          {card && item.kind === 'video' && thumbnail && <span className="pointer-events-none absolute inset-0 grid place-items-center" aria-hidden>
            <span className="grid size-5 place-items-center rounded-full bg-black/60 text-white shadow-sm"><IconPlayerPlayFilled size={11} className="ml-0.5" /></span>
          </span>}
          {loading && (
            <span className="absolute inset-0 grid place-items-center bg-background/70">
              <IconLoader2
                size={16}
                className="animate-spin motion-reduce:animate-none"
              />
            </span>
          )}
          {card && statusIcon}
        </span>
        {card ? namedEntityCard && <span className="flex min-w-0 flex-col text-left text-xs font-semibold leading-tight text-[#1A1D23]">
          <ChatReferenceName name={item.label} />
          <span className="text-[10px] font-normal text-[#9AA3B2]">Entity</span>
        </span> : inline ? <span className="chat-reference-token__name">{item.kind === 'entity' ? `@${item.label}` : item.label}</span> : <ChatReferenceName name={item.label} />}
        {loading && (
          <span role="status" className="sr-only">
            {item.label} 上传中
          </span>
        )}
      </span>
      {!card && statusIcon}
      {onRemove && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className={cn('absolute cursor-pointer rounded-md', card ? '-right-1 -top-1 size-4 border-0 bg-black/60 text-white hover:bg-black/80 hover:text-white dark:hover:bg-black/80 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:pointer-events-none group-hover/material:opacity-100 group-hover/material:pointer-events-auto group-focus-within/material:opacity-100 group-focus-within/material:pointer-events-auto' : 'right-0 top-0 size-6')}
          disabled={disabled}
          aria-label={`移除素材：${item.label}`}
          onClick={(event) => {
            event.stopPropagation();
            onRemove();
          }}
        >
          <IconX size={12} className={card ? 'size-2.5' : undefined} />
        </Button>
      )}
    </Container>
  );
}
