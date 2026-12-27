// 读取用户发送时的素材节点快照，供会话展示和审核身份匹配使用，不创建画布节点。
import { readAssetRegistered } from '@/lib/assets/assetRegistrationFields'
import { requireReferenceNodeId } from '../canvasReferenceId'
import type { MuseRef } from '@/api/museChatProtocol'
import type { ChatMessage } from '@/stores/chatRuntimeStore'
import type { ChatAttachmentItem } from './ChatAttachments'
import { selectedCanvasResult, readCanvasEntity, readCanvasEntityImages } from '../canvasContent'
import { readChatAuditDisplay } from './chatAuditMaterials'
import { resolveTextNodePlainText } from '../nodes/taskNode/textNodeContent'

// 仅用于读取不透明素材对象；不校验或修改 Chat 请求与服务端原值。
function object(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined
}

// Entity 展示仍取主图；本次任务审核按实际 triple 结果身份关联，不改原结果或登记字段。
function entityMaterial(node: Record<string, unknown>, key: string): ChatAttachmentItem {
  const { main, triple, function_type: functionType } = readCanvasEntity(node)
  const item: ChatAttachmentItem = { key, kind: 'entity', label: node.name as string, url: main?.http_url,
    resultId: triple?.id, assetId: triple?.asset_id ?? undefined,
    thumbnailUrl: main?.thumbnail_url, entityFunctionType: functionType, auditViews: readCanvasEntityImages(node) }
  return { ...item, ...readChatAuditDisplay(item, {}) }
}

// 上传回执读取内部节点，档案和已有画布素材直接使用发送时的完整节点。
export function readUserAssetNodes(asset: Record<string, unknown>) {
  const uploadedNodes = object(asset.result_data)?.nodes
  return Array.isArray(uploadedNodes) ? uploadedNodes.map(object) : [asset]
}

// 正式快照必须包含真实节点 ID，缺少身份时终止本条消息的素材匹配。
function nodeMaterial(node: Record<string, unknown> | undefined, key: string): ChatAttachmentItem | null {
  const nodeId = requireReferenceNodeId(node?.id)
  if (!node || typeof node.name !== 'string') return null
  if (node.kind === 'entity') {
    return { ...entityMaterial(node, key), nodeId }
  }
  const kind = node.kind
  if (kind !== 'image' && kind !== 'video' && kind !== 'audio' && kind !== 'text') return null
  const result = selectedCanvasResult(node)
  return { key, nodeId, kind, label: node.name, url: result?.http_url ?? '',
    resultId: result?.id, assetId: result?.asset_id ?? undefined,
    ...(kind === 'text' ? { textContent: resolveTextNodePlainText({ ...object(node.inputs), kind, content: node.content } as Parameters<typeof resolveTextNodePlainText>[0]) } : {}),
    thumbnailUrl: result?.thumbnail_url ?? undefined, isAssetRegistered: readAssetRegistered(result) }
}

// 正文和附件只按节点 ID 关联，名称和地址允许相同。
export function findUserMessageMaterial(items: ChatAttachmentItem[], ref: MuseRef) {
  const id = requireReferenceNodeId(ref?.id)
  return items.find(item => requireReferenceNodeId(item.nodeId) === id)
}

// 首次发送与历史共用完整节点读取；审核快照按节点身份叠加，缺少完整数据的引用仅展示名称。
export function readUserMessageMaterials(message: ChatMessage): ChatAttachmentItem[] {
  const items = (message.museAssets ?? []).flatMap((asset, index): ChatAttachmentItem[] => {
    const key = `${message.id}:asset:${index}`
    return readUserAssetNodes(asset).flatMap((node, i) => { const item = nodeMaterial(node, `${key}:${i}`); return item ? [item] : [] })
  })
  for (const asset of message.assets ?? []) {
    const nodeId = requireReferenceNodeId(asset?.nodeId)
    const current = items.find(item => item.nodeId === nodeId)
    if (current) {
      // 本轮审核状态仅用于展示，不回写 museAssets；刷新后仅依赖服务端返回的审核字段。
      if (asset.auditStatus) current.auditStatus = asset.auditStatus
    } else {
      items.push({ key: `${message.id}:local:${items.length}`, nodeId, kind: asset.mediaType ?? 'image',
        label: asset.title, url: asset.url, thumbnailUrl: asset.thumbnailUrl, textContent: asset.textContent,
        isAssetRegistered: asset.isAssetRegistered, auditStatus: asset.auditStatus })
    }
  }
  for (const ref of message.museRefs ?? []) {
    const current = findUserMessageMaterial(items, ref)
    if (current) current.label = ref.name
    else items.push({ key: `${message.id}:ref:${ref.id}`, nodeId: ref.id, kind: ref.type, label: ref.name, url: '' })
  }
  return items
}
