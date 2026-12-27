// 处理组选区中“创建模板”按钮的校验与模板弹窗初始化。
import { toast } from '@/components/toast'
import type { GroupSelectionActionContext, GroupSelectionActionModule } from './types'

// 读取当前选中的组及其子图，满足模板创建条件时打开名称弹窗。
export function runCreateGroupTemplateAction(context: GroupSelectionActionContext): void {
  if (context.selectedGroupIds.length !== 1) {
    toast('请先选择一个分组', 'info')
    return
  }
  const groupId = context.selectedGroupIds[0]
  const subgraph = context.collectGroupSubgraph(groupId)
  if (!subgraph || subgraph.nodes.length <= 1) {
    toast('组内没有可发布的工作流节点', 'warning')
    return
  }

  context.openWorkflowNameDialog({
    mode: 'template',
    groupId,
    initialName: `模板 · ${subgraph.groupLabel}`,
    previewUrl: context.resolveSubgraphPreviewImageUrl(subgraph.nodes),
  })
}

export const createGroupTemplateAction: GroupSelectionActionModule = {
  execute: runCreateGroupTemplateAction,
}
