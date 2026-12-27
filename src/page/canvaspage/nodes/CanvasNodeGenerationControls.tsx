// 协调节点规范输入、素材变化和模型控件，避免主节点组件维护重复模型状态。
import React from 'react'
import { findAvailableModelSelection, findModelSwitchSelection, getModelSelectionReason } from '@/lib/models/canvasModelAvailability'
import { getCanvasModelSettings, getCanvasParameterDefaults } from '@/lib/models/canvasModelCatalog'
import type { CanvasModelNodeType } from '@/api/canvasModels'
import { useRFStore } from '@/stores/canvasStore'
import { useCanvasModelCatalogStore } from '@/stores/canvasModelCatalogStore'
import { toast } from '@/components/toast'
import { buildCanvasModelSelectionPatch, readCanvasNodeModel, readCanvasNodeParameters } from '../canvasConfigRuntime'
import { countCanvasRequestMaterials, resolveCanvasCapability } from '../canvasGenerationState'
import { CanvasNodeModelControls, type CanvasNodeModelSelection } from './CanvasNodeModelControls'

// 协调节点模型选择，控件隐藏时仍保留素材联动；运行和只读期间不修改选择。
export function CanvasNodeGenerationControls({ nodeId, nodeType, disabled }: { nodeId: string; nodeType: CanvasModelNodeType; disabled: boolean }) {
  const nodes = useRFStore(state => state.nodes)
  const edges = useRFStore(state => state.edges)
  const ready = useCanvasModelCatalogStore(state => state.status === 'ready')
  const config = useCanvasModelCatalogStore(state => state.config)
  const response = useCanvasModelCatalogStore(state => state.response)
  const data = nodes.find(node => node.id === nodeId)?.data
  const capabilityKey = resolveCanvasCapability(data?.inputs as { capability?: string } | undefined)

  // 写入前重新核对最新素材；自动补选并入素材操作，避免撤销后再次补选而吞掉重做。
  const changeSelection = React.useCallback((selection: CanvasNodeModelSelection, automatic = false) => {
    const catalog = useCanvasModelCatalogStore.getState()
    const state = useRFStore.getState()
    const current = state.nodes.find(node => node.id === nodeId)
    if (disabled || !current || catalog.status !== 'ready' || !catalog.config || !catalog.templates || !catalog.response) return
    const model = catalog.response.data.models.find(item => item.id === selection.modelId && item.node_type === nodeType)
    if (getModelSelectionReason(model, selection.capabilityKey, countCanvasRequestMaterials(nodeId, state.nodes, state.edges), 'node')) return
    try {
      state.updateNodeData(nodeId, buildCanvasModelSelectionPatch(nodeType, selection,
        { config: catalog.config, templates: catalog.templates, models: catalog.response.data.models }, current.data.inputs), { deferAutoSave: true, preserveHistory: automatic })
    } catch (error) { toast(error instanceof Error ? error.message : '模型选择无效', 'warning') }
  }, [nodeId, nodeType, disabled])

  const modelId = readCanvasNodeModel(data)
  const materialCounts = countCanvasRequestMaterials(nodeId, nodes, edges)
  React.useEffect(() => {
    if (!ready || disabled || !data || !response) return
    const models = response.data.models.filter(item => item.node_type === nodeType)
    // 当前模式有效则保留；否则先在同一模型内补选，整个模型不支持素材时才跨模型匹配。
    // 同一组合不写回，因此连断线、重挂载和撤销重做均不会重置用户参数。
    const next = findModelSwitchSelection(models.find(item => item.id === modelId), capabilityKey, materialCounts, 'node')
      ?? findAvailableModelSelection(models, { modelId, capabilityKey }, materialCounts, 'node')
    if (!next || (next.modelId === modelId && next.capabilityKey === capabilityKey)) return
    changeSelection({ ...next, parameterValues: getCanvasParameterDefaults(getCanvasModelSettings(models.find(item => item.id === next.modelId), next.capabilityKey)) }, true)
  }, [ready, disabled, data, response, nodeId, nodeType, modelId, capabilityKey, materialCounts.image, materialCounts.video, materialCounts.audio, materialCounts.total, changeSelection])

  if (!data || !config || !response) return null
  return <div className="flex min-w-0 flex-col gap-1 empty:hidden">
    <CanvasNodeModelControls materialCounts={materialCounts} nodeType={nodeType} selection={{ modelId, capabilityKey, parameterValues: readCanvasNodeParameters(data) }} onSelectionChange={changeSelection} disabled={disabled} />
  </div>
}
