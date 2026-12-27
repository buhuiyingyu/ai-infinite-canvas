// 按画布节点身份建立会话引用，地址取当前结果／主体主图，审核信息覆盖主体全部当前视图。
import { readAssetRegistered } from '@/lib/assets/assetRegistrationFields'
import type { Node } from '@xyflow/react'
import { selectedCanvasResult, readCanvasEntity, readCanvasEntityImages } from '../canvasContent'
import type { ChatReferenceMedia } from './ChatAttachments'
import { resolveTextNodePlainText } from '../nodes/taskNode/textNodeContent'

// 媒体读取当前结果，Entity 按 type 读取主图与图片审核项；主体引用只使用节点身份。
export function readChatNodeReference(node: Node): ChatReferenceMedia | null {
  const { kind, label } = node.data
  if (typeof label !== 'string') return null
  const base = { key: `node:${node.id}`, nodeId: node.id, label }
  if (kind === 'entity') {
    const { main, function_type: functionType } = readCanvasEntity(node.data)
    const auditViews = readCanvasEntityImages(node.data)
    return { ...base, kind: 'entity', url: main?.http_url, thumbnailUrl: main?.thumbnail_url, entityFunctionType: functionType, auditViews, isAssetRegistered: auditViews.length > 0 && auditViews.every(view => readAssetRegistered(view) === true) }
  }
  if (kind === 'text') return { ...base, kind, url: '', textContent: resolveTextNodePlainText(node.data) }
  if (kind !== 'image' && kind !== 'video' && kind !== 'audio') return null
  const result = selectedCanvasResult(node.data)
  if (typeof result?.http_url !== 'string' || !result.http_url.trim()) return null
  return { ...base, kind, url: result.http_url,
    storageUrl: typeof result.url === 'string' ? result.url : undefined,
    thumbnailUrl: typeof result.thumbnail_url === 'string' ? result.thumbnail_url : undefined,
    assetId: typeof result.asset_id === 'string' ? result.asset_id : undefined,
    isAssetRegistered: readAssetRegistered(result) }
}
