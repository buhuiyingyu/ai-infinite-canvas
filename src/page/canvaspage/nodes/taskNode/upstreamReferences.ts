// 收集节点入线素材及预览；区分节点名称展示与选中结果的素材身份。
import type { Edge, Node } from '@xyflow/react'
import type { AssetMentionRef } from '../function/actionHelpers'
import { selectedCanvasResult, readCanvasEntity, readCanvasEntityImages } from '../../canvasContent'
import { isCanvasUploadPlaceholder } from '../../import/canvasUploadPlaceholder'
import { isRemoteUrl } from './utils'
import { resolveTextNodePlainText } from './textNodeContent'
import { requireReferenceNodeId } from '../../canvasReferenceId'

type NodeDataRecord = Record<string, unknown>

export type OrderedUpstreamReferenceItem = {
  edgeId: string
  sourceNodeId: string
  sourceKind: 'image' | 'video'
  label: string
  thumbnailUrl: string | null
  referenceUrl: string | null
}

export type UpstreamReferenceDisplayItem = {
  edgeId: string
  sourceNodeId: string
  sourceKind: string
  label: string
  thumbnailUrl?: string | null
  previewUrl?: string | null
  textContent?: string
}

export type NodePrimaryAssetReference = {
  url?: string | null
  assetId?: string | null
  assetRefId: string
  displayName: string
}

// 仅用目标节点保存的来源 ID 顺序调整引用，未排序的条目保持原有先后关系。
function getReferenceOrderForTargetNode(targetNode: Node | undefined): string[] {
  const data = getNodeDataRecord(targetNode)
  const raw = data.upstreamReferenceOrder
  if (!Array.isArray(raw)) return []
  return raw
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean)
}

function applyReferenceOrder<T extends { sourceNodeId: string }>(items: T[], order: string[]): T[] {
  if (!items.length || !order.length) return items
  const rankById = new Map(order.map((id, index) => [id, index] as const))
  return [...items].sort((left, right) => {
    const leftRank = rankById.get(left.sourceNodeId)
    const rightRank = rankById.get(right.sourceNodeId)
    if (leftRank === undefined && rightRank === undefined) return 0
    if (leftRank === undefined) return 1
    if (rightRank === undefined) return -1
    return leftRank - rightRank
  })
}

function getNodeDataRecord(node: Pick<Node, 'data'> | null | undefined): NodeDataRecord {
  const raw = node?.data
  return raw && typeof raw === 'object' ? (raw as NodeDataRecord) : {}
}

function getTrimmedString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

export function getNodeLabel(node: Node): string {
  const data = getNodeDataRecord(node)
  return getTrimmedString(data.label) || String(node.id)
}

// 画布引用身份只取节点 ID，素材 ID 单独随所选结果或 Entity 主图传递。
export function extractNodePrimaryAssetReference(node: Node | null | undefined): NodePrimaryAssetReference | null {
  if (!node) return null
  const assetRefId = requireReferenceNodeId(node.id)
  if (node.data.kind === 'entity') {
    const { main } = readCanvasEntity(node.data)
    return { url: main?.http_url, assetId: main?.asset_id, assetRefId, displayName: node.data.label as string }
  }
  const item = selectedCanvasResult(node.data)
  if (!item || typeof item.http_url !== 'string' || !isRemoteUrl(item.http_url) || typeof item.asset_id !== 'string' || typeof item.name !== 'string') return null
  return { url: item.http_url, assetId: item.asset_id, assetRefId, displayName: item.name }
}

// 收集入线媒体和 Entity 候选；主体使用节点身份与名称，图片只读取 main 结果，不补缩略图。
export function collectConnectedUpstreamAssetMentionRefs(nodes: Node[], edges: Edge[], targetId: string): AssetMentionRef[] {
  const sourceIds = new Set(edges.filter(edge => edge.target === targetId).map(edge => edge.source))
  return nodes.flatMap(node => {
    if (!sourceIds.has(node.id) || (node.data.kind !== 'image' && node.data.kind !== 'video' && node.data.kind !== 'audio' && node.data.kind !== 'entity')) return []
    const asset = extractNodePrimaryAssetReference(node)
    if (!asset || typeof node.data.label !== 'string') return []
    // graphNodeToRuntimeData 将顶层 name 原样映射为 label；保留完整名称用于同名计数。
    const name = node.data.label
    const kind = node.data.kind as AssetMentionRef['kind']
    // 只规范化展示地址，不改写服务端结果；否则卡片能加载的图片会在正文中被 URL 校验丢弃。
    const thumbnailUrl = getTrimmedString(kind === 'entity' ? readCanvasEntity(node.data).main?.thumbnail_url
      : selectedCanvasResult(node.data)?.thumbnail_url || (kind === 'image' ? asset.url : null))
    return [{
      nodeId: node.id, kind, thumbnailUrl: kind === 'entity' ? readCanvasEntity(node.data).main?.thumbnail_url : isRemoteUrl(thumbnailUrl) ? thumbnailUrl : null,
      username: asset.assetRefId, rawLabel: name, displayName: name,
      source: 'asset' as const, assetUrl: asset.url, assetId: asset.assetId, assetRefId: asset.assetRefId, assetName: asset.displayName,
      ...(kind === 'entity' ? { auditViews: readCanvasEntityImages(node.data), entityFunctionType: readCanvasEntity(node.data).function_type } : {}),
    }]
  })
}

// 只读取所选视频的封面，不抓取视频帧作为替代。
export function pickVideoTailFrameFromNode(node: Node | null | undefined): string {
  return getTrimmedString(node && selectedCanvasResult(node.data)?.thumbnail_url)
}

export function collectPoseReferenceUrlsFromNode(node: Node | null | undefined): string[] {
  const data = getNodeDataRecord(node)
  const output: string[] = []
  const poseRefs = Array.isArray(data.poseReferenceImages) ? data.poseReferenceImages : []
  if (poseRefs.length > 0) {
    poseRefs.forEach((value) => {
      const url = getTrimmedString(value)
      if (url) output.push(url)
    })
    return output
  }
  const stickmanUrl = getTrimmedString(data.poseStickmanUrl)
  if (stickmanUrl) output.push(stickmanUrl)
  return output
}

// 逆序收集每个来源的最新入线，默认把最近一张可用视频封面排在图片前，再应用用户顺序。
export function collectOrderedUpstreamReferenceItems(
  nodes: Node[],
  edges: Edge[],
  targetId: string,
): OrderedUpstreamReferenceItem[] {
  const inbound = edges.filter((edge) => edge.target === targetId)
  if (!inbound.length) return []

  const nodeById = new Map(nodes.map((node) => [node.id, node] as const))
  const seen = new Set<string>()
  const items: OrderedUpstreamReferenceItem[] = []
  let video: OrderedUpstreamReferenceItem | undefined
  for (const edge of inbound.reverse()) {
    const node = nodeById.get(edge.source)
    if (!node || seen.has(node.id)) continue
    seen.add(node.id)
    const kind = getTrimmedString(getNodeDataRecord(node).kind)
    if (kind === 'video' && !video) {
      const previewUrl = pickVideoTailFrameFromNode(node)
      if (isRemoteUrl(previewUrl)) {
        video = {
          edgeId: edge.id,
          sourceNodeId: node.id,
          sourceKind: 'video',
          label: getNodeLabel(node),
          thumbnailUrl: previewUrl,
          referenceUrl: previewUrl,
        }
      }
      continue
    }
    if (kind !== 'image') continue

    // 预览图与请求用的原图各自校验，缺少其中一项时仍保留另一项。
    const result = selectedCanvasResult(node.data)
    const thumbnail = getTrimmedString(result?.thumbnail_url)
    const original = getTrimmedString(result?.http_url)
    const thumbnailUrl = isRemoteUrl(thumbnail) ? thumbnail : null
    const referenceUrl = isRemoteUrl(original) ? original : null
    if (!thumbnailUrl && !referenceUrl) continue
    items.push({
      edgeId: edge.id,
      sourceNodeId: node.id,
      sourceKind: 'image',
      label: getNodeLabel(node),
      thumbnailUrl,
      referenceUrl,
    })
  }

  if (video) items.unshift(video)
  return applyReferenceOrder(items, getReferenceOrderForTargetNode(nodeById.get(targetId)))
}

// 展示入线素材或文本；Entity 名称取节点，图片取 main 结果，上传占位仍等待完整节点。
export function collectConnectedUpstreamReferenceItems(
  nodes: Node[],
  edges: Edge[],
  targetId: string,
): UpstreamReferenceDisplayItem[] {
  const nodeById = new Map(nodes.map(node => [node.id, node] as const))
  const items = edges.filter(edge => edge.target === targetId).flatMap(edge => {
    const node = nodeById.get(edge.source)
    if (!node || isCanvasUploadPlaceholder(node)) return []
    const data = getNodeDataRecord(node)
    const kind = getTrimmedString(data.kind)
    const result = selectedCanvasResult(data)
    const thumbnail = kind === 'entity'
      ? getTrimmedString(readCanvasEntity(data).main?.thumbnail_url)
      : kind === 'image' ? getTrimmedString(result?.thumbnail_url || result?.http_url)
        : kind === 'video' ? getTrimmedString(result?.thumbnail_url) : ''
    // 方卡仍用视频封面；悬停播放只读取同一所选结果的原片地址。
    const preview = kind === 'entity' ? getTrimmedString(readCanvasEntity(data).main?.http_url)
      : kind === 'image' ? getTrimmedString(result?.http_url)
        : kind === 'video' ? getTrimmedString(result?.http_url) : ''
    const label = kind === 'entity' ? getTrimmedString(data.label)
      : kind === 'image' || kind === 'video' ? getTrimmedString(result?.name) : ''
    return [{
      edgeId: edge.id,
      sourceNodeId: node.id,
      sourceKind: kind,
      label: kind === 'entity' ? data.label as string : label || getNodeLabel(node),
      thumbnailUrl: kind === 'entity' ? readCanvasEntity(data).main?.thumbnail_url : isRemoteUrl(thumbnail) ? thumbnail : null,
      previewUrl: kind === 'entity' ? readCanvasEntity(data).main?.http_url : isRemoteUrl(preview) ? preview : null,
      ...(kind === 'text' ? { textContent: resolveTextNodePlainText(node.data) } : {}),
    }]
  })
  return applyReferenceOrder(items, getReferenceOrderForTargetNode(nodeById.get(targetId)))
}
