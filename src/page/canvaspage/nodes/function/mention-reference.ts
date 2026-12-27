import { requireReferenceNodeId } from '../../canvasReferenceId'
import type { Data } from '@/page/canvaspage/nodes/function/actionHelpers'
import { type MentionSuggestionItem } from '@/page/canvaspage/nodes/taskNode/components/PromptSection'
import React from 'react'

export type UseMentionAppliedOptions = {
  data: Data
  updateNodeData: (id: string, patch: Record<string, unknown>) => void
  id: string
}

// 图片编辑参数按来源节点更新绑定，下载地址只用于传输，可由不同节点共用。
export function useMentionApplied(options: UseMentionAppliedOptions) {
  const { data, updateNodeData, id } = options
  return React.useCallback((item: MentionSuggestionItem) => {
    if (item.source !== 'asset') return
    const assetBinding = item.assetBinding
    const assetRefId = requireReferenceNodeId(assetBinding?.assetRefId)
    if (!assetBinding?.url) return
    const nodeData = data && typeof data === 'object' && !Array.isArray(data)
      ? data as Record<string, unknown>
      : {}
    const existingReferenceImages = Array.isArray(nodeData.referenceImages)
      ? nodeData.referenceImages
        .map((value) => (typeof value === 'string' ? value.trim() : ''))
        .filter(Boolean)
      : []
    const nextReferenceImages = existingReferenceImages.includes(assetBinding.url)
      ? existingReferenceImages
      : [...existingReferenceImages, assetBinding.url].slice(0, 12)
    const existingAssetInputs = Array.isArray(nodeData.assetInputs)
      ? nodeData.assetInputs.filter((entry) => entry && typeof entry === 'object' && !Array.isArray(entry))
      : []
    const existingIndex = existingAssetInputs.findIndex((entry) => {
      const record = entry as Record<string, unknown>
      return record.assetRefId === assetRefId
    })
    const nextAssetInput = {
      url: assetBinding.url,
      role: 'reference',
      ...(assetBinding.assetId ? { assetId: assetBinding.assetId } : null),
      assetRefId,
      ...(assetBinding.assetName ? { name: assetBinding.assetName } : null),
    }
    const nextAssetInputs =
      existingIndex >= 0
        ? existingAssetInputs.map((entry, index) => (index === existingIndex ? { ...(entry as Record<string, unknown>), ...nextAssetInput } : entry))
        : [...existingAssetInputs, nextAssetInput].slice(0, 12)
    updateNodeData(id, {
      referenceImages: nextReferenceImages,
      assetInputs: nextAssetInputs,
    })
  }, [data, id, updateNodeData])
}
