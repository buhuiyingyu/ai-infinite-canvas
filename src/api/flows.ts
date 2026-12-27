// 定义资产服务画布卡片包快照及元数据、节点的原子请求。
import { requestEnvelope } from '@/api/client'
import type { GraphNode } from '@/page/canvaspage/graphDocument'
import type { FlowResponseDto } from '@/api/types'
import { groupDataToGraphNode, type CanvasGroupData } from '@/page/canvaspage/canvasGroupData'

export type CardBundle = { group_data?: CanvasGroupData | null; nodes: GraphNode[] }
export type PublicCard = { nodeId: string; flowId: string; name: string | null; data: CardBundle }
export type AcCanvasSnapshot = {
  flowId: string
  projectData: { id: string; name: string; version: number }
  name: string
  version: number
  flowList: Array<{ flowId: string; name: string; version: number }>
  sessionList: Array<{ sessionId: string; name: string; version: number }>
  nodeList: PublicCard[]
  createdAt: string
  updatedAt: string
}
export type CardReceipt = { operationId: string; flowId: string; items: Array<{ nodeId: string; version: number; isDeleted: boolean }> }
export type FlowReceipt = CardReceipt & { version: number }

/** 只接受与当前写入同身份的回执，防止迟到或错画布响应推进保存状态。 */
function readReceipt<T extends CardReceipt>(flowId: string, operationId: string, receipt: T): T {
  if (!receipt || receipt.flowId !== flowId || receipt.operationId !== operationId || !Array.isArray(receipt.items)) throw new Error('画布保存回执身份无效')
  return receipt
}

/** 读取原始卡片包快照，并核对画布及项目身份。 */
export async function fetchAcCanvasSnapshot(id: string): Promise<AcCanvasSnapshot> {
  const response = await requestEnvelope<{ code: number; data: AcCanvasSnapshot }>({ baseURL: '', url: `/asset/v1/flows/${encodeURIComponent(id)}` })
  const snapshot = response.data
  if (!snapshot || snapshot.flowId !== id || typeof snapshot.projectData?.id !== 'string' || !snapshot.projectData.id.trim() ||
    typeof snapshot.projectData.name !== 'string' || !Number.isSafeInteger(snapshot.projectData.version) || snapshot.projectData.version < 0 ||
    !Number.isSafeInteger(snapshot.version) || snapshot.version < 0) throw new Error('画布项目基础信息无效')
  if (!Array.isArray(snapshot.nodeList)) throw new Error('画布快照响应无效')
  return snapshot
}

/** 将卡片包展开为内部图；组根不含归属字段，成员归属须与卡包一致。 */
export async function fetchServerFlow(id: string): Promise<FlowResponseDto> {
  const snapshot = await fetchAcCanvasSnapshot(id)
  const seen = new Set<string>()
  const nodes: GraphNode[] = []
  for (const card of snapshot.nodeList) {
    const group = card.data?.group_data
    const members = card.data?.nodes
    if (card.flowId !== id || !Array.isArray(members) || !members.length ||
      card.nodeId !== (group?.id ?? members[0]?.id) || (!group && members.length !== 1)) throw new Error('画布卡片包身份无效')
    if (members.some(node => node.node_type === 'group' || node.group_id !== (group?.id ?? null))) throw new Error('画布卡片包成员归属无效')
    for (const node of [...(group ? [groupDataToGraphNode(group)] : []), ...members]) {
      if (!node || typeof node.id !== 'string' || !node.id.trim() || seen.has(node.id) ||
        typeof node.version !== 'number' || !Number.isSafeInteger(node.version) || node.version < 0) throw new Error('画布节点身份或版本无效')
      seen.add(node.id)
      nodes.push(node)
    }
  }
  return {
    id: snapshot.flowId, name: snapshot.name, ownerType: 'project', ownerId: snapshot.projectData.id,
    projectData: snapshot.projectData, version: snapshot.version, sessionList: snapshot.sessionList,
    createdAt: snapshot.createdAt, updatedAt: snapshot.updatedAt,
    data: {
      format: 'canvas-graph', graphId: snapshot.flowId, revision: snapshot.version,
      name: snapshot.name, maxGroupDepth: 1,
      viewport: { x: 0, y: 0, zoom: 1 },
      creationOptions: [], canvasActions: [], nodes,
    },
  }
}

/** 提交画布名称；调用方按产品约定将已读画布版本加一后传入。 */
export async function putFlowMetadata(flowId: string, payload: { operationId: string; version: number; name: string }): Promise<FlowReceipt> {
  const response = await requestEnvelope<{ code: number; data: FlowReceipt }>({ baseURL: '', url: `/asset/v1/flows/${encodeURIComponent(flowId)}/metadata`, method: 'PUT', data: payload })
  const receipt = readReceipt(flowId, payload.operationId, response.data)
  if (!Number.isSafeInteger(receipt.version) || receipt.version < 0) throw new Error('画布元数据回执版本无效')
  return receipt
}

/** 保存完整卡片包并返回含 items 的回执；确认阶段校验身份和版本，避免成功响应格式错误导致重放写入。 */
export async function postFlowNodesSave(flowId: string, payload: { operationId: string; nodeList: Array<{ nodeId: string; data: CardBundle }>; removeGroups?: Array<{ id: string; version: number }> }): Promise<CardReceipt> {
  const response = await requestEnvelope<{ code: number; data: CardReceipt }>({ baseURL: '', url: `/asset/v1/flows/${encodeURIComponent(flowId)}/nodes/save`, method: 'POST', data: payload })
  return response.data
}

/** 按已读版本删除节点；删除整组时明确包含成员和组策略。 */
export async function postFlowNodesDelete(flowId: string, payload: { operationId: string; nodes: Array<{ nodeId: string; version: number }>; affectedGroups?: Array<{ id: string; version: number }>; groupPolicy?: 'delete-members' }): Promise<CardReceipt> {
  const response = await requestEnvelope<{ code: number; data: CardReceipt }>({ baseURL: '', url: `/asset/v1/flows/${encodeURIComponent(flowId)}/nodes/delete`, method: 'POST', data: payload })
  return readReceipt(flowId, payload.operationId, response.data)
}
