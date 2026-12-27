// 静态展示单个上游参考卡，复用会话审核图标和主体详情，保留断线及媒体所有权。
import { Button as ActionIcon } from '@/components/AppButton'
import { IconLinkOff, IconPlayerPlayFilled } from '@tabler/icons-react'
import { CanvasNodeKindIcon } from '../../CanvasNodeTypeIcon'
import type { UpstreamReferenceDisplayItem } from '@/page/canvaspage/nodes/taskNode/upstreamReferences'
import { ManagedImage } from '@/lib/resources'

import { useRFStore } from '@/stores/canvasStore'
import { readCanvasAuditMaterial, readChatAuditDisplay } from '../../../chat/chatAuditMaterials'
import type { ChatAuditResult } from '../../../chat/chatAssetRegistration'
import { ChatReferenceAuditIcon } from '../../../chat/ChatReferenceChip'
import { EntityAuditPopover } from '../../../components/EntityAuditPopover'

// 展示上游素材、序号及审核状态；素材与 Entity 统一淡紫背景，审核失败红框及按边身份断线保持不变。
export function UpstreamReferenceCard({ item, ordinal, targetNodeId, onRemove, disabled, auditByUrl }: {
  item: UpstreamReferenceDisplayItem
  ordinal: number
  targetNodeId: string
  onRemove: (edgeId: string) => void
  disabled: boolean
  auditByUrl: Record<string, ChatAuditResult>
}) {
  const source = useRFStore(state => state.nodes.find(node => node.id === item.sourceNodeId))
  const material = source ? readCanvasAuditMaterial(source) : undefined
  const audit = material ? readChatAuditDisplay(material, auditByUrl) : {}
  return (
  <div
      className={[
        'group/material tc-task-node__upstream-reference-card nodrag nopan relative flex h-9.5 flex-none items-center rounded-md border',
        'bg-[#f7f5ff]',
        audit.auditStatus === 'FAILED' ? 'border-destructive' : item.sourceKind === 'entity' ? 'border-[#e9e3fa]' : 'border-border',
        item.sourceKind === 'entity' ? 'max-w-44 gap-1.5 pr-4' : 'w-9.5 justify-center',
      ].join(' ')}
      role="group"
      aria-label={`引用节点：${item.label}`}
      draggable={false}
    >
      <span aria-hidden="true" className="tc-task-node__upstream-reference-ordinal pointer-events-none absolute -left-1 -top-1 z-10 flex h-3.5 min-w-3.5 items-center justify-center rounded-full border-0 bg-[#7B5BFF] px-0.5 text-[10px] font-medium leading-none text-white">{ordinal}</span>
      <span className={`relative flex shrink-0 items-center justify-center ${item.sourceKind === 'entity' ? 'size-9 rounded-md bg-[#eee9fc]' : 'size-full'}`}>
      {item.thumbnailUrl ? <ManagedImage
        className={`tc-task-node__upstream-reference-image block rounded-md object-cover ${item.sourceKind === 'entity' ? 'size-9 shrink-0' : 'size-full'}`}
        src={item.thumbnailUrl}
        alt={item.label}
        draggable={false}
        kind="thumbnail"
        variantKey="thumbnail"
        priority="prefetch"
        ownerNodeId={targetNodeId}
        ownerSurface="task-node-upstream-reference"
        ownerRequestKey={`task-node-upstream-reference:${targetNodeId}:${item.edgeId}`}
        loading="lazy"
        decoding="async"
        fetchPriority="low"
        referrerPolicy="no-referrer"
      /> : <span className={`text-muted-foreground ${item.sourceKind === 'entity' ? 'flex size-9 shrink-0 items-center justify-center' : ''}`} aria-hidden="true">
        <CanvasNodeKindIcon kind={item.sourceKind} />
      </span>}
      {item.sourceKind === 'video' && item.thumbnailUrl && <span className="tc-task-node__upstream-reference-play pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden="true">
        <span className="flex size-5 items-center justify-center rounded-full bg-black/60 text-white shadow-sm"><IconPlayerPlayFilled size={11} className="ml-0.5" /></span>
      </span>}
      <ChatReferenceAuditIcon status={audit.auditStatus} error={audit.auditError} className="absolute bottom-0 right-0 z-10 place-items-end" />
      </span>
      {item.sourceKind === 'entity' && <span className="flex min-w-0 flex-col text-left leading-tight">
        <EntityAuditPopover name={item.label} views={material?.auditViews} byUrl={auditByUrl} className="truncate text-left text-xs font-semibold text-[#1A1D23]" />
        <span className="text-[10px] font-normal text-[#9AA3B2]">Entity</span>
      </span>}
      <ActionIcon size="icon-xs" variant="ghost" disabled={disabled} aria-label={`断开 ${item.label} 连线`} onClick={(event) => {
          event.preventDefault()
          event.stopPropagation()
          onRemove(item.edgeId)
        }} className="tc-task-node__upstream-reference-remove absolute -top-1 -right-1 z-10 size-3.5 min-w-3.5 rounded-[4px] border-0 bg-black/60 p-0 hover:bg-black/80 dark:hover:bg-black/80 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:pointer-events-none group-hover/material:opacity-100 group-hover/material:pointer-events-auto group-focus-within/material:opacity-100 group-focus-within/material:pointer-events-auto"><IconLinkOff className="size-3 text-white" stroke={1.8} aria-hidden /></ActionIcon>
    </div>
  )
}
