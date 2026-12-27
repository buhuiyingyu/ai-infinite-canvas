// 在空节点下方操作区按模型 node_type 展示模型、能力和参数入口。
import { countMediaKinds, findModelSwitchSelection, getModelSelectionReason, type MaterialCounts } from '@/lib/models/canvasModelAvailability'
import { getCanvasModelCapabilities, getCanvasModelSettings, getCanvasParameterDefaults } from '@/lib/models/canvasModelCatalog'
import { Button } from '@/components/AppButton'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { IconArrowBarRight, IconChevronDown, IconCopy, IconLayoutGrid, IconSquarePlus, IconSquareLetterT, IconVideo } from '@tabler/icons-react'
import type { CanvasModelNodeType, CanvasModelParameterValue } from '@/api/canvasModels'
import { useCanvasModels } from '@/storeHooks/useCanvasModels'
import { ChatComposerModelMenu } from '../chat/ChatComposerModelMenu'
import { ChatComposerParameters } from '../chat/ChatComposerParameters'
import '../chat/chatComposerToolbar.less'

// 图标只表达模式含义，模式名称、顺序和可用性仍取自模型目录。
const capabilityIcons: Record<string, typeof IconLayoutGrid> = {
  text_to_video: IconSquareLetterT,
  first_frame_to_video: IconCopy,
  first_last_frame_to_video: IconCopy,
  multi_reference_to_video: IconSquarePlus,
  video_edit: IconVideo,
  video_extension: IconArrowBarRight,
}

export type CanvasNodeModelSelection = {
  modelId: string
  capabilityKey: string
  parameterValues: Record<string, CanvasModelParameterValue>
}

// 节点的模型、模式和参数入口各自按弹层展开状态高亮。文本节点只在有多个模型时展示，切换时保留可用模式并采用目标层参数。
export function CanvasNodeModelControls({
  nodeType,
  selection,
  onSelectionChange,
  disabled = false,
  materialCounts = countMediaKinds([]),
}: {
  nodeType: CanvasModelNodeType
  selection: { modelId: string; capabilityKey: string; parameterValues: Record<string, CanvasModelParameterValue> }
  onSelectionChange: (selection: CanvasNodeModelSelection) => void
  disabled?: boolean
  materialCounts?: MaterialCounts
}) {
  const { models, loading, error } = useCanvasModels(nodeType)
  // 按文本模型总数判断，素材变化导致的置灰不影响显隐。父组件仍负责自动补选。
  if (nodeType === 'text' && models.length <= 1) return null

  const orderedModels = models
  const saved = selection
  const model = orderedModels.find((item) => item.id === saved?.modelId)
  const modelCapabilities = getCanvasModelCapabilities(model)
  const capabilities = Object.entries(modelCapabilities)
  const capabilityKey = saved.capabilityKey
  const capability = modelCapabilities[capabilityKey]
  const SelectedModeIcon = capabilityIcons[capabilityKey] ?? IconLayoutGrid
  const modeTitle = `${{ text: '文本', image: '图片', video: '视频', audio: '音频' }[nodeType]}生成模式`
  const settings = getCanvasModelSettings(model, capabilityKey)
  // 只展示当前层级声明的参数；节点里没有选中值时不代填接口默认值。
  const savedValues = saved.parameterValues
  const parameterValues = Object.fromEntries((settings?.params ?? []).flatMap((parameter) => {
    const selected = savedValues[parameter.key]
    const value = selected
    return value === undefined ? [] : [[parameter.key, value]]
  }))


  return <div className="canvas-node-model-controls flex min-w-0 flex-wrap items-center gap-1 [&>button]:rounded-full [&>button]:font-normal [&>button]:text-[#4A5160] [&>button_svg]:text-[#9AA3B2]">
    {orderedModels.length ? <ChatComposerModelMenu
      display="node"
      models={orderedModels}
      materialCounts={materialCounts}
      value={model?.id ?? ''}
      loading={loading}
      error={error}
      disabled={disabled}
      onValueChange={(modelId) => {
        const nextModel = orderedModels.find((item) => item.id === modelId)
        if (!nextModel || disabled) return
        const next = findModelSwitchSelection(nextModel, capabilityKey, materialCounts, 'node')
        if (!next || (next.modelId === saved.modelId && next.capabilityKey === capabilityKey)) return
        // 即使保留同一模式，也须替换为目标模型该模式的参数，不能继承旧模型值。
        onSelectionChange({ ...next, parameterValues: getCanvasParameterDefaults(getCanvasModelSettings(nextModel, next.capabilityKey)) })
      }}
    /> : <span role="status" className="text-xs text-muted-foreground">暂无可用模型</span>}
    {capabilities.length > 0 ? <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="sm" className="h-7 min-w-0 max-w-44 px-2.5" disabled={disabled || !capabilities.length} aria-label={`选择能力，当前${capability?.name ?? '未选择'}`} title={`选择能力：${capability?.name ?? '未选择'}`}>
        <SelectedModeIcon aria-hidden size={14} stroke={1.6} />
        <span className="truncate">{capability?.name ?? '选择能力'}</span><IconChevronDown aria-hidden size={14} />
      </Button>} />
      <DropdownMenuContent side="top" align="start" className="canvas-controls-popup canvas-capability-popup w-[min(212px,calc(100vw-1.5rem))] rounded-xl p-1.5 text-left">
        <p className="px-2 py-1.5 text-xs font-normal leading-4 text-[#9AA3B2]">{modeTitle}</p>
        <DropdownMenuRadioGroup value={capabilityKey} aria-label={modeTitle} className="space-y-0.5" onValueChange={(nextKey) => {
          if (!model || disabled || nextKey === capabilityKey || getModelSelectionReason(model, nextKey, materialCounts, 'node')) return
          // 选中模式时只采用该模式接口给出的 fixed/default 原始值。
          onSelectionChange({ modelId: model.id, capabilityKey: nextKey, parameterValues: getCanvasParameterDefaults(modelCapabilities[nextKey]) })
        }}>
          {capabilities.map(([key, item]) => {
            const ModeIcon = capabilityIcons[key] ?? IconLayoutGrid
            return <DropdownMenuRadioItem key={key} value={key} closeOnClick disabled={disabled || Boolean(getModelSelectionReason(model, key, materialCounts, 'node'))}
              className="min-h-8 justify-start gap-2.5 rounded-[10px] px-2 py-1.5 text-left text-[13px] font-normal leading-5 [&_[data-slot=dropdown-menu-radio-item-indicator]]:hidden">
              <ModeIcon aria-hidden className="size-4" stroke={1.6} />
              <span>{item.name}</span>
            </DropdownMenuRadioItem>
          })}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu> : null}
    {!!settings?.params?.length && <ChatComposerParameters
      display="node"
      separateCapability
      materialCounts={materialCounts}
      model={model}
      capabilityKey={capabilityKey}
      parameterValues={parameterValues}
      onParameterChange={(key, value) => {
        if (!model || disabled) return
        onSelectionChange({ modelId: model.id, capabilityKey, parameterValues: { ...parameterValues, [key]: value } })
      }}
      disabled={disabled || !settings}
    />}
  </div>
}
