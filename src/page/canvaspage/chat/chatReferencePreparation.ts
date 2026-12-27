// 为一条提交预留素材节点身份，保护已有引用的保存，并复用同次重试的映射。
import type { MuseChatRequest } from '@/api/museChatProtocol'
import { requiresFaceAudit } from './chatAuditMaterials'
import { anchorChatOutputs } from './canvasInsertion'
import { layoutCanvasBatch } from '../canvasPlacement'
import { canvasCenter } from '../canvasViewport'
import { getNodeRenderMetrics } from '../nodeSizes'
import type { CanvasNodeInsertion } from '../canvasNodeFocus'
import { useRFStore } from '@/stores/canvasStore'
import { useUIStore } from '@/stores/uiStore'
import type { ChatReferenceMedia } from './ChatAttachments'
import type { AttachedDoc } from './attachedDocs'
import type { PendingChatSubmission } from './chatRunRecovery'
import { markChatReferenceInserted } from './chatRunRecovery'
import { readChatNodeReference } from './chatNodeReference'
import { convertCanvasResources } from '@/api/canvasResources'
import { projectUnplacedCanvasResourceNodes, orderConvertedResources } from '../import/canvasResourceNodes'
import type { ChatSelectedEntity } from '@/stores/chatRuntimeStore'
import { collectChatMaterials, reserveChatMaterialOrder } from './chatMaterialOrder'
import { requireReferenceNodeId } from '../canvasReferenceId'
import type { ChatMention } from './museRefs'

type Plan = PendingChatSubmission['referenceNodes']

// 加入时只预留引用和顺序，尚未确定发送锚点，暂不计算画布位置。
export async function convertChatResources(assetIds: string[] = [], entityIds: string[] = [], existingNodes = useRFStore.getState().nodes): Promise<ChatReferenceMedia[]> {
  const addedOrder = reserveChatMaterialOrder()
  const projected = projectUnplacedCanvasResourceNodes(await convertCanvasResources({ assetIds, entityIds }), existingNodes)
  return orderConvertedResources(projected, assetIds).map(node => {
    const ref = readChatNodeReference(node)
    if (!ref) throw new Error('转换结果不能作为会话素材')
    return { ...ref, addedOrder, key: 'prepared:' + node.id, nodeId: undefined, canvasGraph: { nodes: [node.data.graphNode] } }
  })
}
// 发送沿用会话的身份去重和加入顺序，只消费已准备节点，不重复拼入 Entity 或重新转换。
export async function prepareChatResources(media: ChatReferenceMedia[], entities: ChatSelectedEntity[]) {
  return { media: collectChatMaterials([...media, ...entities.map(item => item.reference)]) }
}

// 画布引用复用节点；新增素材整批投影，首页无视口时也分别排布，待落图记录冻结节点身份与位置。
export function planChatReferenceNodes(media: ChatReferenceMedia[], docs: AttachedDoc[], existingNodes = useRFStore.getState().nodes, anchor?: { x: number; y: number }) {
  const nodes: Plan = []
  const sourceNodeIds = new Map<string, string>()
  const staged = media.filter(item => item.nodeId == null)
  // 首页和画布都只在发送时居中排版一次，已有引用不参与新素材的布局。
  const initial = staged.length ? projectUnplacedCanvasResourceNodes(staged.map(item => {
    const graph = item.canvasGraph as { nodes?: unknown[] } | undefined
    if (!Array.isArray(graph?.nodes)) throw new Error('上传素材缺少画布节点，无法发送')
    if (graph.nodes.length !== 1) throw new Error('上传素材的画布节点类型无效')
    return graph.nodes[0]
  }), existingNodes) : []
  const projected = initial.length ? layoutCanvasBatch(initial, anchor ?? canvasCenter({ w: 0, h: 0 }), { align: 'center' }) : []
  const projectedByMedia = new Map(staged.map((item, index) => [item, projected[index]]))
  const refs = media.map(item => {
    const node = projectedByMedia.get(item)
    if (node && node.data.kind !== item.kind) throw new Error('上传素材的画布节点类型无效')
    const id = requireReferenceNodeId(item.nodeId ?? node?.id)
    sourceNodeIds.set(item.nodeId ? `node:${item.nodeId}` : `upload:${item.key}`, id)
    if (node) nodes.push({ id, label: item.label, inserted: false, type: 'taskNode',
      position: node.position, data: node.data })
    return { id, name: item.label, kind: item.kind }
  })
  // B09 未确认文本上传的服务端节点来源，禁止再拼造 text 节点及 ID。
  if (docs.length) throw new Error('文本附件的画布节点协议尚未确认，暂不支持发送，请将内容粘贴到正文')
  return { nodes, refs, sourceNodeIds }
}

// 草稿中的上传键只能通过本轮素材计划解析，禁止把临时键或资产 ID 当成正式节点发送。
export function resolveChatNodeMentions(mentions: ChatMention[], sourceNodeIds: ReadonlyMap<string, string>): ChatMention[] {
  return mentions.map(mention => ({
    ...mention, id: requireReferenceNodeId(mention.sourceKey === undefined ? mention.id : sourceNodeIds.get(mention.sourceKey)),
  }))
}

// 沿用原有的发送前保存范围，仅保存画布上已有的改动，不修改引用或发起审核。
export async function saveExistingChatReferences(payload: MuseChatRequest, staged: Plan, isCurrent: () => boolean): Promise<void> {
  const mode = payload.museMode
  // 旧流程只在这些模型引用已有节点时等待画布保存，不扩大到 Agent 或其他模型。
  if (mode === 'agent' || !requiresFaceAudit(mode, payload.generationOptions?.[mode]?.model)) return
  const stagedIds = new Set(staged.filter(node => !node.inserted).map(node => node.id))
  const referencedIds = new Set((payload.museRefs ?? []).map(ref => ref.id))
  const sources = useRFStore.getState().nodes.filter(node => referencedIds.has(node.id) && !stagedIds.has(node.id))
  if (!sources.length) return
  // 保存期间可能取消发送、切换画布或删除引用，提交前必须复核。
  const checkCurrent = () => {
    const ui = useUIStore.getState()
    if (!isCurrent() || ui.viewOnly || ui.currentProject?.id !== payload.projectId || ui.currentFlow.id !== payload.flowId) {
      throw new DOMException('画布已切换或不可编辑', 'AbortError')
    }
    if (sources.some(source => !useRFStore.getState().nodes.some(node => node.id === source.id))) throw new Error('引用节点已删除，请重新选择后发送')
  }
  checkCurrent()
  if (!useUIStore.getState().isDirty) return
  const save = (window as Window & { silentSaveProject?: () => Promise<void> }).silentSaveProject
  if (!save) throw new Error('画布保存尚未就绪，请重试')
  await save()
  checkCurrent()
  if (useUIStore.getState().isDirty) throw new Error('画布尚未保存完成，请重试')
}

// 同次提交重用预留 ID 并恢复 Entity 展示宽度；已插入节点缺失时停止，不改协议尺寸。
export function materializeChatReferenceNodes(pending: PendingChatSubmission, context: CanvasNodeInsertion = {}): void {
  const grouped = pending.referenceNodes
  if (grouped.some(node => !node.type || !node.position)) throw new Error('待添加节点缺少画布运行结构')
  if (new Set(pending.referenceNodes.map(node => node.id)).size !== pending.referenceNodes.length) throw new Error('待添加的节点 ID 重复')
  for (const node of grouped) {
    const existing = useRFStore.getState().nodes.find(item => item.id === node.id)
    if (existing && !node.inserted && JSON.stringify(existing.data.graphNode) !== JSON.stringify(node.data.graphNode)) throw new Error('画布已有同 ID 的其他节点')

    if (node.inserted && !useRFStore.getState().nodes.some(item => item.id === node.id)) throw new Error('本次提交的 Entity 节点已不存在，请重新选择后发送')
  }
  const missing = grouped.filter(node => !useRFStore.getState().nodes.some(item => item.id === node.id))
  if (missing.length) {
    useRFStore.getState().appendImportedNodes(missing.map(node => ({ id: node.id, type: node.type!,
      // 待提交记录不持久化 style；落图时从共用规则恢复，避免主体按内容缩成小卡片。
      ...(node.data.kind === 'entity' ? { style: { width: getNodeRenderMetrics({ kind: 'entity' }).w } } : {}),
      position: node.position!, data: node.data, ...(node.parentId ? { parentId: node.parentId } : null) })), [], context)
    useUIStore.getState().setDirty(true)
  }
  for (const node of grouped) if (!node.inserted) markChatReferenceInserted(pending.payload.sessionId, pending.payload.requestId, node.id)
  anchorChatOutputs(context, useRFStore.getState().nodes.filter(node => grouped.some(ref => ref.id === node.id)))
  validateChatReferenceNodes(pending)
}

// 受理后按节点身份复核引用快照；Entity 不再依赖主体业务 ID。
export function validateChatReferenceNodes(pending: PendingChatSubmission, includeStaged = false): void {
  for (const ref of pending.payload.museRefs ?? []) {
    requireReferenceNodeId(ref?.id)
    const existing = useRFStore.getState().nodes.find(node => node.id === ref.id)
    const staged = includeStaged ? pending.referenceNodes.find(node => node.id === ref.id && !node.inserted) : undefined
    if (existing && staged && JSON.stringify(existing.data.graphNode) !== JSON.stringify(staged.data.graphNode)) throw new Error('待添加节点与已有节点身份冲突')
    const node = existing ?? (staged && { id: staged.id, type: staged.type, position: staged.position, data: staged.data })
    if (!node) throw new Error(ref.type === 'entity' ? 'Entity 引用节点已删除，无法发送' : '引用节点已删除，无法发送')
    if (node.data.kind !== ref.type) throw new Error('引用节点类型已变化，请重新选择引用后发送')
    if (ref.type === 'entity') continue
    if (ref.type !== 'text') {
      const media = readChatNodeReference(node)
      if (!media?.url || /^(blob:|data:)/i.test(media.url)) throw new Error('引用节点尚未取得可持久化地址')
    }
  }
}
