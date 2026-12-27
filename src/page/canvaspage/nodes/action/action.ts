// 为节点和组选区登记浏览器执行模块；接口按钮的展示字段和顺序由画布配置提供。
import type { GraphNodeAction } from '../../graphDocument'
import { addGroupToChatAction, addToChatAction } from '../function/add-to-chat'
import { cameraAngleAction } from '../function/camera-angle'
import { downloadAction } from '../function/download'
import { imageEditAction } from '../function/image-edit'
import { layerSplitAction } from '../function/layer-split'
import { lightingEditAction } from '../function/lighting-edit'
import { previewAction } from '../function/preview'
import { promptInfoAction } from '../function/prompt-info'
import { promptSamplesAction } from '../function/prompt-samples'
import { reverseAction } from '../function/reverse'
import { regenerateAction } from '../function/regenerate'
import { runAction } from '../function/run'
import { runImageEditAction } from '../function/run-image-edit'
import { runNodeAction } from '../function/run-node'
import { toggleAnchorAction } from '../function/toggle-anchor'
import { editTextAction } from '../function/text-edit'
import { textGenerateAction } from '../function/text-generate'
import { writeContentAction } from '../function/write-content'
import type { NodeActionModule, ToolbarLeafAction } from '../function/types'
import { upscaleAction } from '../function/upscale'
import { videoClipAction } from '../function/video-clip'
import { videoEditAction } from '../function/video-edit'
import { videoExtendAction } from '../function/video-extend'
import { videoGenerationModeAction } from '../function/video-generation-mode'
import { videoFramesAction } from '../function/video-frames'
import { createGroupTemplateAction } from '../function/create-group-template'
import { createGroupWorkflowAction } from '../function/create-group-workflow'
import { selectedGroupAction } from '../function/run-selected-group'
import { groupSelectionAction } from '../function/group-selection'
import { ungroupAction } from '../function/ungroup'
import type { GroupSelectionActionModule } from '../function/types'

type ConfiguredAction =
  | { scope: 'node'; id: string; handlerFile: NodeActionModule }
  | { scope: 'group'; id: string; handlerFile: GroupSelectionActionModule }

// 使用接口下划线 ID 直接绑定模块；同一动作可被 action 和 Try 槽位引用。
export const actionConfig: { action: ConfiguredAction[] } = { action: [
  { id: 'add_to_chat', scope: 'node', handlerFile: addToChatAction },
  { id: 'edit_text', scope: 'node', handlerFile: editTextAction },
  { id: 'camera_angle', scope: 'node', handlerFile: cameraAngleAction },
  { id: 'lighting_edit', scope: 'node', handlerFile: lightingEditAction },
  { id: 'reverse', scope: 'node', handlerFile: reverseAction },
  { id: 'toggle_anchor', scope: 'node', handlerFile: toggleAnchorAction },
  { id: 'video_clip', scope: 'node', handlerFile: videoClipAction },
  { id: 'video_frames', scope: 'node', handlerFile: videoFramesAction },
  { id: 'run', scope: 'node', handlerFile: runAction },
  { id: 'run_node', scope: 'node', handlerFile: runNodeAction },
  { id: 'run_image_edit', scope: 'node', handlerFile: runImageEditAction },
  { id: 'upscale', scope: 'node', handlerFile: upscaleAction },
  { id: 'layer_split', scope: 'node', handlerFile: layerSplitAction },
  // 标注入口先登记 ID，具体执行模块待业务接入。
  { id: 'image_annotate', scope: 'node', handlerFile: {} },
  { id: 'regenerate', scope: 'node', handlerFile: regenerateAction },
  { id: 'video_edit', scope: 'node', handlerFile: videoEditAction },
  { id: 'video_extend', scope: 'node', handlerFile: videoExtendAction },
  { id: 'image_edit', scope: 'node', handlerFile: imageEditAction },
  { id: 'preview', scope: 'node', handlerFile: previewAction },
  { id: 'download', scope: 'node', handlerFile: downloadAction },
  { id: 'prompt_info', scope: 'node', handlerFile: promptInfoAction },
  // 配置仍可能下发该 ID；旧版本面板已退役，仅保留禁用绑定避免节点加载失败。
  { id: 'open_history', scope: 'node', handlerFile: {} },
  { id: 'open_prompt_samples', scope: 'node', handlerFile: promptSamplesAction },
  { id: 'run_selected_group', scope: 'group', handlerFile: selectedGroupAction },
  { id: 'add_group_to_chat', scope: 'group', handlerFile: addGroupToChatAction },
  { id: 'group_selection', scope: 'group', handlerFile: groupSelectionAction },
  { id: 'ungroup_node', scope: 'group', handlerFile: ungroupAction },
  { id: 'create_group_template', scope: 'group', handlerFile: createGroupTemplateAction },
  { id: 'create_group_workflow', scope: 'group', handlerFile: createGroupWorkflowAction },
  // 文本 Try 分别打开生成操作区和正文编辑器，其余入口等待业务接入。
  { id: 'text_generate', scope: 'node', handlerFile: textGenerateAction },
  { id: 'write_content', scope: 'node', handlerFile: writeContentAction },
  { id: 'image_reverse_prompt', scope: 'node', handlerFile: {} },
  { id: 'video_summary', scope: 'node', handlerFile: {} },
  { id: 'video_shot_breakdown', scope: 'node', handlerFile: {} },
  { id: 'video_to_script', scope: 'node', handlerFile: {} },
  { id: 'video_reverse_prompt', scope: 'node', handlerFile: {} },
  // 视频 Try 共用模式切换处理，选中节点打开操作区，不自动提交生成。
  { id: 'text_to_video', scope: 'node', handlerFile: videoGenerationModeAction },
  { id: 'first_last_frame_to_video', scope: 'node', handlerFile: videoGenerationModeAction },
  { id: 'first_frame_to_video', scope: 'node', handlerFile: videoGenerationModeAction },
],
}

// 提供普通节点的执行绑定，组按钮使用各自的组选区上下文。
export const nodeActionList = actionConfig.action.filter(
  (item): item is Extract<ConfiguredAction, { scope: 'node' }> => item.scope === 'node',
)

const warnedActions = new Set<string>()

// 多个节点会反复解析同一配置，开发环境按作用域和 ID 只提示一次未接入的动作。
export function warnUnregisteredAction(scope: ConfiguredAction['scope'], id: string): void {
  if (!import.meta.env.DEV) return
  const message = `未注册的${scope === 'group' ? '组' : '节点'}按钮：${id}`
  if (warnedActions.has(message)) return
  warnedActions.add(message)
  console.warn(message)
}

// 按槽位顺序绑定组处理器，跳过未注册的动作，保留其余按钮的原始展示字段。
export function resolveGroupActions(items: readonly GraphNodeAction[]): ToolbarLeafAction<GroupSelectionActionModule>[] {
  return items.flatMap(item => {
    const binding = actionConfig.action.find(entry => entry.scope === 'group' && entry.id === item.id)
    if (binding?.scope !== 'group') {
      warnUnregisteredAction('group', item.id)
      return []
    }
    return [{ ...item, type: 'action', handlerFile: binding.handlerFile }]
  })
}
