// 将视频 Try 动作 ID 直接匹配模型能力，并切换操作区的模型、模式和默认参数。
import { useRFStore } from '@/stores/canvasStore'
import { useCanvasModelCatalogStore } from '@/stores/canvasModelCatalogStore'
import { getCanvasModelSettings, getCanvasParameterDefaults } from '@/lib/models/canvasModelCatalog'
import { buildCanvasModelSelectionPatch } from '../../canvasConfigRuntime'
import type { NodeActionModule } from './types'

export const videoGenerationModeAction: NodeActionModule = {
  // Try 优先使用当前模型；否则仅采用配置为该动作明确指定的默认模型。
  execute({ nodeId, viewOnly }, action) {
    if (viewOnly) return
    const state = useRFStore.getState()
    const node = state.nodes.find(item => item.id === nodeId)
    if (!node || node.data.kind !== 'video') throw new Error('当前节点不是视频节点')
    if (node.data.status === 'queued' || node.data.status === 'running') return
    const { config, templates, response } = useCanvasModelCatalogStore.getState()
    if (!config || !templates || !response) throw new Error('模型目录尚未就绪')
    const currentId = (node.data.inputs as { model?: { id?: string } } | undefined)?.model?.id
    const defaultId = config.capabilities.find(item => item.id === action.id)?.default_model?.id
    const model = response.data.models.find(item => item.id === currentId && item.node_type === 'video' && Object.prototype.hasOwnProperty.call(item.capabilities ?? {}, action.id))
      ?? response.data.models.find(item => item.id === defaultId && item.node_type === 'video' && Object.prototype.hasOwnProperty.call(item.capabilities ?? {}, action.id))
    if (!model) throw new Error('暂无支持该功能的视频模型')
    state.updateNodeData(nodeId, buildCanvasModelSelectionPatch('video', {
      modelId: model.id, capabilityKey: action.id,
      parameterValues: getCanvasParameterDefaults(getCanvasModelSettings(model, action.id)),
    }, { config, templates, models: response.data.models }, node.data.inputs))
    // 未选中的空节点也能点击 Try，单选后展示同一操作区。
    state.onNodesChange(state.nodes.map(item => ({ id: item.id, type: 'select' as const, selected: item.id === nodeId })))
  },
}
