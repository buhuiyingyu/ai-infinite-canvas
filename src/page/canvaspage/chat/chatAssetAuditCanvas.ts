// 将会话中已确认通过的普通图片审核结果同步到当前画布，不改动发送快照或触发审核。
import type { MuseAssetAuditPart } from '@/api/museChatProtocol'
import { useRFStore } from '@/stores/canvasStore'
import { useAiChatRuntimeStore } from '@/stores/chatRuntimeStore'
import { useUIStore } from '@/stores/uiStore'
import { mergeMediaAuditSuccess } from '../canvasAuditRegistration'
import { selectedCanvasResult } from '../canvasContent'
import type { CanvasNodeInsertion } from '../canvasNodeFocus'
import { isCanvasUploadPlaceholder } from '../import/canvasUploadPlaceholder'
import { buildChatAssetAuditIndex, readChatAssetAuditMark } from './chatAssetAuditDisplay'
import { assetAuditEventKey } from './chatAssetAuditParts'
import { findBlockingChatCancellation } from './chatCancellationState'
import { readUserAssetNodes } from './chatUserMaterials'

type AuditReceipt = Omit<MuseAssetAuditPart, 'type'>

// 消息提交后再读已归并的修订；本批回执只圈定候选，最终结论与原轮用户消息图标一致。
export function syncChatAssetAuditCanvas(receipts: readonly AuditReceipt[], scope: CanvasNodeInsertion & { sessionKey: string }): void {
  const candidates = receipts.filter(receipt => receipt.materials.some(item => item.status === 'SUCCESS'))
  if (!candidates.length) return
  const chat = useAiChatRuntimeStore.getState()
  const ui = useUIStore.getState()
  if (ui.viewOnly || !scope.canvasProjectId || !scope.canvasFlowId || ui.currentProject?.id !== scope.canvasProjectId
    || ui.currentFlow.id !== scope.canvasFlowId || chat.currentSessionId !== scope.sessionKey) return
  const messages = chat.runtimeBySessionId[scope.sessionKey]?.messages
  if (!messages) return
  const index = buildChatAssetAuditIndex(messages)
  for (const receipt of candidates) {
    const owner = messages.find(message => message.role === 'assistant' && message.id === receipt.message_id)
    const runId = owner?.runId
    if (!runId || owner.messageStatus === 'cancelled' || findBlockingChatCancellation(scope.sessionKey, runId)) continue
    // 缓冲或快照中的旧成功不能越过同一 Job 的新修订，顶层 node_id 仅标识生成目标。
    const audit = index.get(runId)?.get(receipt.job_id)?.audit
    if (!audit || assetAuditEventKey(audit) !== assetAuditEventKey(receipt) || audit.audit_revision !== receipt.audit_revision) continue
    const user = messages.find(message => message.role === 'user' && message.runId === runId)
    const sources = user?.museAssets?.flatMap(readUserAssetNodes)
    if (!sources) continue
    for (const item of audit.materials) {
      if (item.status !== 'SUCCESS') continue
      const source = sources.find(node => node?.kind === 'image' && node.id === item.node_id)
      const result = source && selectedCanvasResult(source)
      if (!result || result.id !== item.result_id || result.asset_id !== item.asset_id) continue
      const identity = { nodeId: item.node_id, resultId: item.result_id, assetId: item.asset_id }
      if (readChatAssetAuditMark(index, runId, identity).auditPassed !== true) continue

      // 对最新画布做局部合并，保留用户的选图、布局和连线；无变化时不触发自动保存。
      const canvas = useRFStore.getState()
      const current = canvas.nodes.find(node => node.id === item.node_id)
      if (current?.data.kind !== 'image' || isCanvasUploadPlaceholder(current)) continue
      const next = mergeMediaAuditSuccess(current, result)
      if (next !== current) {
        canvas.patchNodeDataWithoutHistory(current.id, { content: next.data.content, graphNode: next.data.graphNode })
        ui.setDirty(true)
      }
    }
  }
}
