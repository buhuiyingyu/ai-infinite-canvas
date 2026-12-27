// 管理 Chat 模型与能力选择，按素材类型和数量补选可用组合，运行中保持请求快照。
import { getCanvasModelSettings, getCanvasParameterDefaults } from '@/lib/models/canvasModelCatalog'
import { findAvailableModelSelection, findModelSwitchSelection, getModelSelectionReason, type MaterialCounts, type ModelSelection } from '@/lib/models/canvasModelAvailability'
import React from 'react'
import { useCanvasModels } from '@/storeHooks/useCanvasModels'
import { isChatInputLocked, useAiChatRuntimeStore, type ChatComposerSelection } from '@/stores/chatRuntimeStore'
import { useCanvasModelCatalogStore } from '@/stores/canvasModelCatalogStore'
import type { CanvasModelParameterValue } from '@/api/canvasModels'
import type { MuseMode } from '@/api/types'

// 首页配置回填和自动匹配按同一顺序比较四项素材数量。
export function chatMaterialSignature({ image, video, audio, total }: MaterialCounts): string {
  return `${image}:${video}:${audio}:${total}`
}

// 手选模型保留可用模式，素材变化优先全能参考；首页回填在素材基线变化前保留原值，无效组合只阻止发送。
export function useChatModelSelection(tabId: string, mode: MuseMode, selection: ChatComposerSelection, locked: boolean, counts: MaterialCounts) {
  const catalog = useCanvasModels(mode === 'agent' ? null : mode)
  const models = catalog.models
  const config = useCanvasModelCatalogStore(state => state.config)
  const ready = useCanvasModelCatalogStore(state => state.status === 'ready')
  const selectionMode = mode === 'image' ? 'image' : 'video'
  const { image, video, audio, total } = counts
  const materialCounts = React.useMemo(() => ({ image, video, audio, total }), [image, video, audio, total])
  // 按会话与生成类型记录已处理的计数，Agent 往返和上传占位替换不覆盖手选；不写入持久化协议。
  const matchedMaterials = React.useRef(new Map<string, string>())
  // 一次写入模型、模式及默认参数并解除回填保护；同一组合只解除保护，不重置参数。
  const choose = React.useCallback((next: ModelSelection) => {
    if (!ready || mode === 'agent' || locked || isChatInputLocked(tabId)) return
    const model = models.find(item => item.id === next.modelId)
    if (getModelSelectionReason(model, next.capabilityKey, materialCounts, 'chat')) return
    useAiChatRuntimeStore.getState().updateSessionRuntime(tabId, current => {
      const previous = current.composerSelections[selectionMode]
      const composerSelectionBaseline = current.composerSelectionBaseline?.mode === mode ? undefined : current.composerSelectionBaseline
      if (previous.modelId === next.modelId && previous.capabilityKey === next.capabilityKey) return composerSelectionBaseline === current.composerSelectionBaseline
        ? current : { ...current, composerSelectionBaseline }
      return { ...current, composerSelectionBaseline, composerSelections: { ...current.composerSelections,
        [selectionMode]: { ...next, values: getCanvasParameterDefaults(getCanvasModelSettings(model, next.capabilityKey)) } } }
    })
  }, [ready, tabId, mode, locked, models, materialCounts, selectionMode])
  React.useEffect(() => {
    if (!tabId || !ready || mode === 'agent' || locked || isChatInputLocked(tabId)) return
    const runtime = useAiChatRuntimeStore.getState().runtimeBySessionId[tabId]
    // 同一轮 effect 可能已回填配置；旧渲染不能用默认选项覆盖刚写入的运行态。
    if (!runtime || runtime.composerSelections[selectionMode] !== selection) return
    const initial = config?.node_types.find(item => item.id === mode)
    const preferred = selection.modelId ? selection : { modelId: initial?.default_model?.id ?? '', capabilityKey: initial?.default_capability ?? '' }
    const scope = `${tabId}:${mode}`
    const signature = chatMaterialSignature(materialCounts)
    const baseline = runtime.composerSelectionBaseline?.mode === mode ? runtime.composerSelectionBaseline : undefined
    const previous = baseline?.materialSignature ?? matchedMaterials.current.get(scope)
    matchedMaterials.current.set(scope, signature)
    if (baseline) {
      if (baseline.materialSignature === signature) return
      // 素材实际变化后恢复自动匹配；目录加载、运行结束和重复渲染不解除保护。
      useAiChatRuntimeStore.getState().updateSessionRuntime(tabId, current => ({ ...current, composerSelectionBaseline: undefined }))
    }
    const next = findAvailableModelSelection(models, preferred, materialCounts, 'chat', previous !== undefined && previous !== signature)
    if (next) choose(next)
  }, [tabId, ready, mode, locked, models, config, selection, selectionMode, materialCounts, choose])

  // 手选模型保留可用的当前模式，否则按可见菜单顺序补选；choose 同次替换目标层参数。
  const selectModel = (modelId: string) => {
    const next = findModelSwitchSelection(models.find(model => model.id === modelId), selection.capabilityKey, materialCounts, 'chat')
    if (next) choose(next)
  }
  // 模式必须同时满足入口可见性与当前素材限制。
  const selectCapability = (capabilityKey: string) => choose({ modelId: selection.modelId, capabilityKey })
  // 保存接口原始参数值；身份检查防止旧弹层覆盖刚自动切换的新模型。
  const selectParameter = (key: string, value: CanvasModelParameterValue) => {
    if (locked || isChatInputLocked(tabId)) return
    useAiChatRuntimeStore.getState().updateSessionRuntime(tabId, current => {
      const previous = current.composerSelections[selectionMode]
      if (previous.modelId !== selection.modelId || previous.capabilityKey !== selection.capabilityKey) return current
      return { ...current, composerSelections: { ...current.composerSelections, [selectionMode]: { ...previous, values: { ...previous.values, [key]: value } } } }
    })
  }
  const materialLimitReason = mode === 'agent' ? undefined : !ready ? '模型配置尚未就绪'
    : getModelSelectionReason(models.find(model => model.id === selection.modelId), selection.capabilityKey, materialCounts, 'chat')
  return { ...catalog, models, materialCounts, materialLimitReason, selectModel, selectCapability, selectParameter }
}
