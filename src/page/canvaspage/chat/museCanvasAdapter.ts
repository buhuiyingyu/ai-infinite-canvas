// 实时和历史共用公开 parts 投影；画布只接收真实 Job 身份，不读取工具原始输出。
import type { MuseHistoryItem, MusePart } from '@/api/museChatProtocol'
import type { ChatMessage } from '@/stores/chatRuntimeStore'
import { formatMessageTime } from './chatMessageRuntime'
import { withMessageParts } from './museMessageParts'
import type { CanvasJobReceipt } from '../runner/canvasJobs'
export type MuseCanvasMessage = ChatMessage

// 从公开媒体和清单已受理项提取 Job；未知尝试保持原卡等待，不触发画布任务。
export function readMusePartJobs(parts: readonly MusePart[]): CanvasJobReceipt[] {
  const jobs = new Map<string, CanvasJobReceipt>()
  const attempts = new Map<string, string>()
  // 同一 Job 和尝试只能绑定一个原节点；冲突向调用方报错以恢复来源。
  const add = (receipt: CanvasJobReceipt, attempt?: string) => {
    const existing = jobs.get(receipt.jobId)
    if (existing && (existing.nodeId !== receipt.nodeId || existing.kind !== receipt.kind)
      || attempt && attempts.has(attempt) && attempts.get(attempt) !== receipt.jobId) throw new Error('生成回执身份冲突，请恢复原清单')
    jobs.set(receipt.jobId, receipt)
    if (attempt) attempts.set(attempt, receipt.jobId)
  }
  for (const part of parts) {
    if (part.type === 'media') {
      if (part.checklist_id) {
        if (!part.node_id || !part.attempt_id || !part.task_item_id || !part.version) throw new Error('清单媒体缺少原节点或尝试身份')
        const card = parts.find(candidate => candidate.type === 'card.generation_checklist' && candidate.checklist_id === part.checklist_id && candidate.version === part.version)
        if (card?.type === 'card.generation_checklist') {
          const item = card.items.find(item => item.task_item_id === part.task_item_id)
          const attempt = card.outputs?.find(output => output.attempt_id === part.attempt_id)
          if (!item || item.node_id !== part.node_id || item.node_type !== part.kind
            || attempt && (attempt.node_id !== part.node_id || attempt.task_item_id !== part.task_item_id || attempt.job_id && attempt.job_id !== part.job_id)) throw new Error('清单媒体与原尝试不匹配，请恢复原清单')
        }
      }
      add({ jobId: part.job_id, ...(part.node_id ? { nodeId: part.node_id } : {}), kind: part.kind,
        ...(part.checklist_id ? { requireExistingNode: true } : {}) }, part.attempt_id)
    }
    if (part.type === 'card.generation_checklist') for (const output of part.outputs ?? []) {
      if (!output.job_id) continue
      const item = part.items.find(item => item.task_item_id === output.task_item_id)
      if (!item || item.node_id !== output.node_id) throw new Error('生成回执与清单节点不匹配，请恢复原清单')
      add({ jobId: output.job_id, nodeId: output.node_id, kind: item.node_type, requireExistingNode: true }, output.attempt_id)
    }
  }
  return [...jobs.values()]
}
// 标记从历史载入的助手消息，公开片段保持原样，派生正文只用于复制和滚动。
export function mapMuseCanvasHistoryItem(item: MuseHistoryItem): ChatMessage {
  const base = { id: item.id, runId: item.runId, role: item.role, ts: formatMessageTime(item.createdAt), phase: 'final' as const }
  if (item.role === 'user') return { ...base, content: item.content, skillRefs: item.skillRefs, skills: item.skills, museRefs: item.museRefs, museAssets: item.museAssets }
  return withMessageParts({ ...base, fromHistory: true, index: item.index, content: '', messageStatus: item.status }, item.parts)
}
