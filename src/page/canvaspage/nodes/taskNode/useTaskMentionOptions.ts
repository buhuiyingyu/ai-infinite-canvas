// 订阅当前节点的上游素材，并将同一素材节点归并为一个联想项。
import React from 'react'
import { useRFStore } from '@/stores/canvasStore'
import type { AssetMentionRef } from '../function/actionHelpers'
import { collectConnectedUpstreamAssetMentionRefs } from './upstreamReferences'

const EMPTY_ASSET_REFS: AssetMentionRef[] = []

// 比较联想项内容，避免资产刷新时触发无意义的状态更新。
const areAssetMentionRefsEqual = (a: AssetMentionRef[], b: AssetMentionRef[]) => {
  if (a === b) return true
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    const ai = a[i]
    const bi = b[i]
    if (ai.nodeId !== bi.nodeId) return false
    if (ai.kind !== bi.kind || ai.thumbnailUrl !== bi.thumbnailUrl) return false
    if (ai.username !== bi.username) return false
    if (ai.displayName !== bi.displayName) return false
    if (ai.rawLabel !== bi.rawLabel || ai.assetId !== bi.assetId || ai.assetUrl !== bi.assetUrl || ai.assetRefId !== bi.assetRefId || ai.assetName !== bi.assetName) return false
  }
  return true
}

// 只有单选时需要联想候选，断线后立即移除对应素材。
export function useTaskMentionOptions(id: string, active: boolean) {
  const canvasAssetMentionRefs = useRFStore(
    React.useCallback((s): AssetMentionRef[] => {
      if (!active) return EMPTY_ASSET_REFS
      return collectConnectedUpstreamAssetMentionRefs(s.nodes, s.edges, id)
    }, [id, active]),
    areAssetMentionRefsEqual,
  )
  return React.useMemo(() => {
    // 不同节点即便引用同一资产也要分别保留，以便名称编号和选择。
    const byNodeId = new Map<string, AssetMentionRef>()
    for (const item of canvasAssetMentionRefs) {
      if (!byNodeId.has(item.nodeId)) byNodeId.set(item.nodeId, item)
    }
    return Array.from(byNodeId.values())
  }, [canvasAssetMentionRefs])
}
