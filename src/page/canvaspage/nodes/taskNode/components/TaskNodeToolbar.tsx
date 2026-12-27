// 根据画布配置组装任务节点顶部动作，将编辑字段交给原有的输入写入逻辑。
import React from 'react'
import { useRFStore } from '@/stores/canvasStore'
import { useCanvasModelCatalogStore } from '@/stores/canvasModelCatalogStore'
import { resolveCanvasToolbarItems } from '../../../canvasConfigRuntime'
import { resolveNodeActionList } from '../../action/resolve'
import type { Data } from '../../function/actionHelpers'
import { updateTaskSchemaInput } from '../../function/schema-input'
import { SchemaNodeControls } from '../../SchemaNodeControls'
import type { TaskNodeCoreType } from '../../taskNodeSchema'
import type { useNodePromptDraft } from '../useNodePromptDraft'

type TaskNodeToolbarProps = {
  id: string
  data: Data
  coreKind: TaskNodeCoreType
  draft: Pick<ReturnType<typeof useNodePromptDraft>, 'prompt' | 'nodeSkill' | 'changeNodeSkill'>
  textEditing: boolean
  visible: boolean
  viewOnly: boolean
  onExecute: React.ComponentProps<typeof SchemaNodeControls>['onExecute']
}

// 工具栏按任务类型解析配置，只有生成来源保留重新生成入口。
export function TaskNodeToolbar({ id, data, coreKind, draft, textEditing, visible, viewOnly, onExecute }: TaskNodeToolbarProps) {
  const { prompt, nodeSkill, changeNodeSkill } = draft
  const updateNodeData = useRFStore(s => s.updateNodeData)
  const canvasConfig = useCanvasModelCatalogStore(state => state.config)
  const configuredToolbar = React.useMemo(() => {
    if (!canvasConfig) return []
    const slots = canvasConfig.node_types.find(item => item.id === coreKind)?.slots.toolbar ?? []
    // 旧配置可能仍下发已退役的视频提示词动作，过滤后再绑定处理器。
    return resolveCanvasToolbarItems(slots, canvasConfig, 'node').filter(item => item.id !== 'video_prompt')
  }, [canvasConfig, coreKind])
  const visibleToolbar = configuredToolbar.filter(item => item.id !== 'regenerate' || data.source === 'generate')
  // 将编辑字段交给共用写入模块，保留任务节点的嵌套路径和提示词镜像。
  const handleSchemaFieldChange = React.useCallback((field: string, value: unknown) => {
    updateTaskSchemaInput(id, data.inputs, field, value, updateNodeData)
  }, [data.inputs, id, updateNodeData])
  return (
    <SchemaNodeControls
      actions={resolveNodeActionList(visibleToolbar)}
      activeActionId={textEditing ? 'edit_text' : undefined}
      prompt={typeof data.inputs?.prompt === 'string' ? data.inputs.prompt : prompt}
      editor={[]}
      skillMode={coreKind}
      skill={nodeSkill}
      onSkillChange={changeNodeSkill}
      incoming={data.connections?.incoming}
      inputs={data.inputs as Record<string, unknown>}
      visible={visible}
      viewOnly={viewOnly}
      onExecute={onExecute}
      onFieldChange={handleSchemaFieldChange}
    />
  )
}
