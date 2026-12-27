// 为节点参考卡和正文标签订阅同一目标的模型要求及审核展示缓存，不修改真实审核状态。
import { useMemo } from 'react'
import { useRFStore } from '@/stores/canvasStore'
import { useUIStore } from '@/stores/uiStore'
import { useCanvasModelCatalogStore } from '@/stores/canvasModelCatalogStore'
import { canvasMaterialAuditKey, useCanvasMaterialAuditStore } from '@/stores/canvasMaterialAuditStore'
import { readCanvasNodeModel } from '../../canvasConfigRuntime'
import { requiresFaceAudit, selectAuditDisplayResults } from '../../chat/chatAuditMaterials'
import type { ChatAuditResult } from '../../chat/chatAssetRegistration'

const EMPTY_AUDIT_RESULTS: Record<string, ChatAuditResult> = {}

// 模型判断只针对生成目标；同时订阅目录变化，失败隐藏不影响成功缓存、重试或其他目标。
export function useNodeAuditDisplay(targetNodeId: string | undefined): Record<string, ChatAuditResult> {
  const projectId = useUIStore(state => state.currentProject?.id)
  const flowId = useUIStore(state => state.currentFlow.id)
  const target = useRFStore(state => state.nodes.find(node => node.id === targetNodeId))
  const catalog = useCanvasModelCatalogStore(state => state.response)
  const key = targetNodeId ? canvasMaterialAuditKey(projectId, flowId, targetNodeId) : undefined
  const byUrl = useCanvasMaterialAuditStore(state => key ? state[key]?.byUrl ?? EMPTY_AUDIT_RESULTS : EMPTY_AUDIT_RESULTS)
  return useMemo(() => selectAuditDisplayResults(byUrl,
    Boolean(target && requiresFaceAudit(target.data.kind as string, readCanvasNodeModel(target.data)))), [byUrl, target, catalog])
}
