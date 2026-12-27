// 按普通参考图、共享锚点、素材输入的顺序收集节点参考图。
import { collectPublicFlowAnchorBindingImageUrls } from '@aideaon/flow-anchor-bindings'
import { readRemoteUrl, uniqueRemoteUrls } from './assetReference'
import { requireReferenceNodeId } from '../canvasReferenceId'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

// 素材按有效条目占用名额，重复地址也占位；由最终合并统一去重。
function collectAssetInputUrls(value: unknown, limit: number): string[] {
  if (!Array.isArray(value)) return []
  const candidates: string[] = []
  for (const item of value) {
    requireReferenceNodeId(item?.assetRefId)
    const url = readRemoteUrl(item.url)
    if (!url) continue
    candidates.push(url)
    if (candidates.length >= limit) break
  }
  return candidates
}

// 先按各来源原有的上限取候选，再按第一次出现的位置合并。
export function collectNodeReferenceImageUrls(nodeData: unknown, limit = 8): string[] {
  if (!isRecord(nodeData)) return []
  const images = Array.isArray(nodeData.referenceImages) ? uniqueRemoteUrls(nodeData.referenceImages, limit) : []
  if (images.length >= limit) return images
  return uniqueRemoteUrls(
    [
      ...images,
      ...collectPublicFlowAnchorBindingImageUrls(nodeData.anchorBindings, limit),
      ...collectAssetInputUrls(nodeData.assetInputs, limit),
    ],
    limit,
  )
}
