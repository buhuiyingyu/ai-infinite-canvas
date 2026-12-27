// 按轮次和 Job 汇总审核快照，供消息图标和画布图片同步共用，不修改原消息。
import type { MuseAssetAuditPart, MuseAuditMaterial } from '@/api/museChatProtocol'
import type { ChatMessage } from '@/stores/chatRuntimeStore'
import type { ChatAttachmentItem } from './ChatAttachments'

type AuditJob = { nodeId: string; referenceIds: Set<string>; audit?: MuseAssetAuditPart }
export type ChatAssetAuditIndex = Map<string, Map<string, AuditJob>>

// 汇总已受理 Job 与审核快照；清单引用只用于未回执判断，实际审核对象以回执三元组为准。
export function buildChatAssetAuditIndex(messages: readonly ChatMessage[]): ChatAssetAuditIndex {
  const index: ChatAssetAuditIndex = new Map()
  for (const message of messages) {
    if (message.role !== 'assistant' || !message.runId) continue
    const jobs = index.get(message.runId) ?? new Map<string, AuditJob>()
    index.set(message.runId, jobs)
    // 只合并同一轮同一目标的 Job，错配身份不能给另一任务附加审核结论。
    const jobFor = (jobId: string, nodeId: string): AuditJob | undefined => {
      const existing = jobs.get(jobId)
      if (existing) return existing.nodeId === nodeId ? existing : undefined
      const job: AuditJob = { nodeId, referenceIds: new Set() }
      jobs.set(jobId, job)
      return job
    }
    for (const part of message.parts ?? []) {
      if (part.type === 'media' && part.node_id) jobFor(part.job_id, part.node_id)
      if (part.type === 'card.generation_checklist') for (const output of part.outputs ?? []) {
        if (!output.job_id) continue
        const item = part.items.find(item => item.task_item_id === output.task_item_id && item.node_id === output.node_id)
        if (!item) continue
        const job = jobFor(output.job_id, output.node_id)
        for (const reference of item.media_inputs) job?.referenceIds.add(reference.id)
      }
      if (part.type === 'media.asset_audit') {
        const job = jobFor(part.job_id, part.node_id)
        if (job && (!job.audit || part.audit_revision > job.audit.audit_revision)) job.audit = part
      }
    }
  }
  return index
}

// 失败只显示公开原因；缺码、超时和未知均不能冒充明确拒绝。
function auditErrorLabel(code: MuseAuditMaterial['error_code']): string {
  switch (code) {
    case 'ASSET_AUDIT_REJECTED': return '素材人脸审核被拒绝'
    case 'ASSET_AUDIT_TIMEOUT': return '素材审核超时'
    case 'ASSET_AUDIT_EXPIRED': return '素材审核结果已过期'
    case 'ASSET_AUDIT_UNKNOWN': return '素材审核结果暂无法确认'
    default: return '素材审核未通过'
  }
}

// 图标和画布回写仅匹配该轮素材的完整身份，全部相关 Job 成功才通过。
export function readChatAssetAuditMark(index: ChatAssetAuditIndex | null, runId: string | undefined,
  item: Pick<ChatAttachmentItem, 'nodeId' | 'resultId' | 'assetId'>): Pick<ChatAttachmentItem, 'auditPassed' | 'auditError'> {
  const states: Array<MuseAuditMaterial | undefined> = []
  if (runId && item.nodeId && item.resultId && item.assetId) for (const job of index?.get(runId)?.values() ?? []) {
    if (job.audit) {
      const material = job.audit.materials.find(material => material.node_id === item.nodeId
        && material.result_id === item.resultId && material.asset_id === item.assetId)
      if (material) states.push(material)
    } else if (job.referenceIds.has(item.nodeId)) {
      // 已明确关联但未回执的 Job 仍是未确认，不能借另一 Job 的成功显示通过。
      states.push(undefined)
    }
  }
  const failed = states.find(state => state?.status === 'FAILED')
  if (failed) return { auditPassed: false, auditError: auditErrorLabel(failed.error_code) }
  return { auditPassed: states.length > 0 && states.every(state => state?.status === 'SUCCESS') ? true : null, auditError: undefined }
}
