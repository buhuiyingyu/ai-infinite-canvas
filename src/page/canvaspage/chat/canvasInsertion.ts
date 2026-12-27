// 聊天每轮固定创作区域，位置上下文仅存在于浏览器，不扩展 Chat 或节点协议。
import type { Node } from '@xyflow/react'
import { useRFStore } from '@/stores/canvasStore'
import { canvasCenter } from '../canvasViewport'
import { relatedCanvasPosition } from '../canvasPlacement'
import { captureCanvasInteraction, type CanvasNodeInsertion } from '../canvasNodeFocus'

const sources = new Map<string, string>()
// 仅记录明确从节点加入会话的交互来源；普通选区不参与定位。
export function setChatInsertionSource(sessionId: string, nodeId?: string): void {
  if (nodeId) sources.set(sessionId, nodeId)
  else sources.delete(sessionId)
}

// 单独冻结无入线清单的操作来源或可见中心，普通 Job 和本轮新素材按全部有效引用定位。
export function captureChatInsertion(sessionId: string, referenceIds: string[]): CanvasNodeInsertion {
  const nodes = useRFStore.getState().nodes
  const sourceId = sources.get(sessionId)
  const source = nodes.find(node => node.id === sourceId)
  const valid = source && (referenceIds.includes(source.id) || nodes.some(node => node.parentId === source.id && referenceIds.includes(node.id)))
  const sourceIds = [...new Set(referenceIds.filter(id => nodes.some(node => node.id === id)))]
  const fallback = valid ? relatedCanvasPosition(nodes, [source.id]) : canvasCenter({ w: 0, h: 0 })
  const anchor = sourceIds.length ? relatedCanvasPosition(nodes, sourceIds) : fallback
  return { interactionVersion: captureCanvasInteraction(), placement: { side: 'right', anchor: fallback },
    batch: { anchor, inputIds: [], sourceIds, ...(valid ? { sourceId: source.id } : {}), sequence: { slots: [] } } }
}

// 素材受理后按已落图的实际位置扩展 Job 上游范围，不影响无入线清单的备用锚点。
export function anchorChatOutputs(context: CanvasNodeInsertion, inputs: Node[]): void {
  if (!context.batch || !inputs.length) return
  context.batch.inputIds = inputs.map(node => node.id)
  context.batch.sourceIds = [...new Set([...(context.batch.sourceIds ?? []), ...context.batch.inputIds])]
  context.batch.anchor = relatedCanvasPosition(useRFStore.getState().nodes, context.batch.sourceIds)
}
