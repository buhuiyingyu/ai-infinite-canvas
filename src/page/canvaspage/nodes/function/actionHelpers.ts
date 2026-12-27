// 提供节点动作共用的数据类型、素材引用和图片控制辅助能力。
import { selectedCanvasResult, type CanvasContent } from '../../canvasContent'
import type { CanvasNodeConnections } from '../../canvasConnections'
import type { OrderedUpstreamReferenceItem } from '@/page/canvaspage/nodes/taskNode/upstreamReferences'
import type { DynamicReferenceEntry } from '@/page/canvaspage/runner/assetReference'
import { requireReferenceNodeId } from '../../canvasReferenceId'
import imageViewControlsModule from '@aideaon/image-view-controls'
import type { Node } from '@xyflow/react'

export const {
  hasActiveImageCameraControl,
  hasActiveImageLightingRig,
  normalizeImageCameraControl,
  normalizeImageLightingRig,
} = imageViewControlsModule

export type Data = Record<string, unknown> & {
  content?: CanvasContent
  connections?: CanvasNodeConnections
  label: string
  kind?: string
  inputs?: Record<string, unknown>
  status?: 'idle' | 'queued' | 'running' | 'success' | 'error' | 'canceled'
  aiChatPlanCreatedAt?: string
  aiChatPlanIsNew?: boolean
  shotNo?: unknown
  shotIndex?: unknown
}

export type AssetMentionRef = {
  nodeId: string
  kind: 'image' | 'video' | 'audio' | 'entity'
  username: string
  displayName: string
  rawLabel: string
  source: 'asset'
  thumbnailUrl?: string | null
  assetUrl?: string | null
  assetId?: string | null
  assetRefId?: string | null
  assetName?: string | null
  auditViews?: import('../../canvasContent').CanvasEntityImage[]
  entityFunctionType?: import('../../canvasContent').CanvasResult['function_type']
}

// 按已排好的参考图顺序提取动态素材绑定，图片使用原图，视频使用已有封面。
export function buildDynamicUpstreamReferenceEntries(
  nodes: Node[],
  orderedItems: OrderedUpstreamReferenceItem[],
): DynamicReferenceEntry[] {
  if (!orderedItems.length) return []
  const nodeById = new Map(nodes.map((node) => [node.id, node] as const))
  const out: DynamicReferenceEntry[] = []
  const seen = new Set<string>()

  orderedItems.forEach((item) => {
    const nodeId = requireReferenceNodeId(item.sourceNodeId)
    if (!item.referenceUrl || seen.has(item.referenceUrl)) return
    seen.add(item.referenceUrl)
    const source = nodeById.get(nodeId)
    if (!source) throw new Error('参考素材对应节点不存在')
    const result = selectedCanvasResult(source.data)
    const assetId = item.sourceKind === 'image' ? result?.asset_id : undefined
    const name = result?.name
    // label 仅用于生成请求中的引用标记，素材身份和文件名须来自结果本身。
    out.push({
      url: item.referenceUrl,
      label: nodeId,
      ...(assetId ? { assetId } : null),
      ...(name ? { name } : null),
    })
  })

  return out
}
