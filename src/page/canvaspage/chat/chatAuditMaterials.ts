// 节点生成按素材收集审核对象，首页与画布会话只读取已有标记用于展示。
import { readAssetRegistered } from '@/lib/assets/assetRegistrationFields'
import type { ChatReferenceMedia } from './ChatAttachments'
import { registerChatAssets, type ChatAuditResult } from './chatAssetRegistration'
import { useCanvasModelCatalogStore } from '@/stores/canvasModelCatalogStore'
import type { Node } from '@xyflow/react'
import { selectedCanvasResult, readCanvasEntityImages } from '../canvasContent'

export type AuditMaterial = Pick<ChatReferenceMedia, 'kind' | 'storageUrl' | 'isAssetRegistered' | 'auditViews'>

// 仅派生当前输入区的展示缓存；免审核时隐藏失败项，不改原缓存、成功记录或审核中的状态。
export function selectAuditDisplayResults(byUrl: Record<string, ChatAuditResult>, required: boolean): Record<string, ChatAuditResult> {
  return required ? byUrl : Object.fromEntries(Object.entries(byUrl).filter(([, result]) => result.status !== 'FAILED'))
}

// 按模型身份读取审核配置，供节点审核及会话既有的展示、保存条件使用。
export function requiresFaceAudit(kind: string, modelId: string | undefined): boolean {
  return (kind === 'image' || kind === 'video') && useCanvasModelCatalogStore.getState().response?.data.models
    .some(model => model.id === modelId && model.node_type === kind && (model.require_face_audit !== undefined ? model.require_face_audit : model.requireFaceAudit) === true) === true
}

// 将当前结果的存储地址映射为会话共用的 storageUrl，Entity 只取主图与衍生图。
export function readCanvasAuditMaterial(node: Pick<Node, 'data'>): AuditMaterial {
  if (node.data.kind === 'entity') {
    return { kind: 'entity', auditViews: readCanvasEntityImages(node.data) }
  }
  const result = selectedCanvasResult(node.data)
  return { kind: node.data.kind as AuditMaterial['kind'], storageUrl: typeof result?.url === 'string' ? result.url : undefined,
    isAssetRegistered: readAssetRegistered(result) }
}

// 节点生成前逐素材审核，成功缓存只属于调用方的当前作用域。
export async function auditMaterials(media: readonly AuditMaterial[], byUrl: Record<string, ChatAuditResult>, onUpdate: (url: string, result: ChatAuditResult) => void, signal: AbortSignal): Promise<void> {
  signal.throwIfAborted()
  const unchecked = collectChatAuditUrls(media).filter(url => byUrl[url]?.status !== 'SUCCESS')
  unchecked.forEach(url => onUpdate(url, { status: 'PROCESSING' }))
  if (unchecked.length) await registerChatAssets(unchecked, onUpdate, signal)
}

// 仅按 gs:// 地址收集并去重待审图片和视频，缺少存储地址时跳过，不用预览地址补齐。
export function collectChatAuditUrls(media: readonly AuditMaterial[]): string[] {
  return [...new Set(media.flatMap(item => {
    const views = item.kind === 'entity' ? item.auditViews ?? []
      : item.kind === 'image' || item.kind === 'video' ? [{ url: item.storageUrl, isAssetRegistered: item.isAssetRegistered }] : []
    return views.filter(view => readAssetRegistered(view) !== true && view.url?.startsWith('gs://')).map(view => view.url!)
  }))]
}
// 会话只读已有标记，节点可叠加 GCS 地址对应的实时结果；Entity 全部当前图片成功才显示整体通过。
export function readChatAuditDisplay(item: AuditMaterial, byUrl: Record<string, ChatAuditResult> = {}): { auditStatus?: ChatAuditResult['status']; auditError?: string } {
  const views = item.kind === 'entity' ? item.auditViews ?? [] : [{ url: item.storageUrl, isAssetRegistered: item.isAssetRegistered }]
  const states = views.map(view => readAssetRegistered(view) === true ? { status: 'SUCCESS' as const } : view.url ? byUrl[view.url] : undefined)
  const failed = states.find(state => state?.status === 'FAILED')
  if (failed) return { auditStatus: 'FAILED', auditError: failed.error }
  if (states.length && states.every(state => state?.status === 'SUCCESS')) return { auditStatus: 'SUCCESS' }
  if (states.some(state => state?.status === 'PROCESSING')) return { auditStatus: 'PROCESSING' }
  return {}
}

