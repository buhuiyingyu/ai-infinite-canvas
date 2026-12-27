// 静态展示混合素材条中的单个 Entity，保留逐视图审核和独立移除。
import { EntityAuditPopover } from '../components/EntityAuditPopover'
import type { ChatAuditResult } from './chatAssetRegistration'
import type { ChatAttachmentItem } from './ChatAttachments'
import { IconUser, IconX } from '@tabler/icons-react'
import { Button } from '@/components/AppButton'
import { ChatReferenceAuditIcon } from './ChatReferenceChip'

// Entity 引用卡统一淡紫底，缩略图贴合卡片内边缘；点击名称仍可查看逐图片审核详情。
export function ChatEntityChip({ item, disabled, onRemove, auditByUrl }: {
  item: ChatAttachmentItem
  auditByUrl: Record<string, ChatAuditResult>
  disabled?: boolean
  onRemove?: () => void
}) {
  return <div data-chat-reference={item.key} aria-label={`素材：${item.label}`}
      className="group/material relative flex h-9.5 min-w-0 max-w-44 shrink-0 items-center gap-1.5 rounded-md border border-[#e9e3fa] bg-[#f7f5ff] pr-4 text-xs">
      <span className="relative flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-md bg-[#eee9fc]">
        {item.thumbnailUrl ? <img src={item.thumbnailUrl} alt="" className="block size-9 min-h-0 min-w-0 max-h-full max-w-full rounded-md object-cover" /> : <IconUser size={18} aria-hidden />}
        <ChatReferenceAuditIcon status={item.auditStatus} error={item.auditError} className="absolute bottom-0 right-0 place-items-end" />
      </span>
      <span className="flex min-w-0 flex-col text-left leading-tight">
        <EntityAuditPopover name={item.label} views={item.auditViews} byUrl={auditByUrl} className="truncate text-left text-xs font-semibold text-[#1A1D23]" />
        <span className="text-[10px] font-normal text-[#9AA3B2]">Entity</span>
      </span>
      {onRemove && <Button type="button" variant="ghost" size="icon" className="absolute -right-1 -top-1 size-4 shrink-0 rounded-md border-0 bg-black/60 text-white hover:bg-black/80 hover:text-white dark:hover:bg-black/80 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:pointer-events-none group-hover/material:opacity-100 group-hover/material:pointer-events-auto group-focus-within/material:opacity-100 group-focus-within/material:pointer-events-auto"
        aria-label={`移除主体：${item.label}`} disabled={disabled} onClick={onRemove}>
        <IconX className="size-2.5" aria-hidden />
      </Button>}
    </div>
}
