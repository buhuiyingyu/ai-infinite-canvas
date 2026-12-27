// 素材审核片段的 Job 绑定与整份快照归并，不改变媒体生成片段或画布节点。
import type { MuseAssetAuditPart, MusePart } from '@/api/museChatProtocol'
import type { ChatMessage } from '@/stores/chatRuntimeStore'

// 事件去重固定在原消息、原 Job 与目标节点，不使用连接内的 SSE id。
export function assetAuditEventKey(part: Omit<MuseAssetAuditPart, 'type'>): string {
  return JSON.stringify([part.message_id, part.job_id, part.node_id, part.event_id])
}

// 首次实时审核必须有可信 Job 绑定；历史／消息快照中的审核片段本身也可提供绑定。
export function hasAssetAuditBinding(message: ChatMessage, audit: Omit<MuseAssetAuditPart, 'type'>): boolean {
  return message.parts?.some(part => ((part.type === 'media' || part.type === 'media.asset_audit')
    && part.job_id === audit.job_id && part.node_id === audit.node_id)
    || (part.type === 'card.generation_checklist' && part.outputs?.some(output => output.job_id === audit.job_id && output.node_id === audit.node_id))) === true
}

// 三元组集合属于该次 Job 的已确认输入，顺序不影响身份，不能用新结果替换原审核素材。
function materialIdentity(part: MuseAssetAuditPart): string {
  return JSON.stringify(part.materials.map(item => JSON.stringify([item.node_id, item.result_id, item.asset_id])).sort())
}

// 同 Job 只接纳更大的整份审核修订；重复、回退或素材错配均保留已确认事实。
export function protectAssetAuditPart(previous: MuseAssetAuditPart, next: MuseAssetAuditPart): MuseAssetAuditPart {
  if (previous.event_id === next.event_id || next.audit_revision <= previous.audit_revision
    || materialIdentity(previous) !== materialIdentity(next)) return previous
  return next
}

// 仅公开审核片段参与事件身份记录，其他 parts 不产生额外运行态字段。
export function collectAssetAuditEventIds(message: ChatMessage, parts: MusePart[]): string[] | undefined {
  const ids = new Set(message.assetAuditEventIds)
  for (const part of parts) if (part.type === 'media.asset_audit') ids.add(assetAuditEventKey(part))
  return ids.size ? [...ids] : undefined
}
