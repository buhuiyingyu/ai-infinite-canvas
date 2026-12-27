// 处理组选区中“创建工作流”按钮的校验与工作流弹窗初始化。
import { toast } from '@/components/toast'
import type { GroupSelectionActionContext, GroupSelectionActionModule } from './types'

// 校验单组选区、项目和子图，满足保存条件时打开工作流名称弹窗。
export function runCreateGroupWorkflowAction(context: GroupSelectionActionContext & { projectId?: string | null }): void {
  if (context.selectedGroupIds.length !== 1) {
    toast('请先选择一个分组', 'info')
    return
  }
  const groupId = context.selectedGroupIds[0]
  if (!context.projectId?.trim()) {
    toast('请先选择项目后再保存工作流资产', 'warning')
    return
  }

  const subgraph = context.collectGroupSubgraph(groupId)
  if (!subgraph || subgraph.nodes.length <= 1) {
    toast('组内没有可保存的工作流节点', 'warning')
    return
  }

  context.openWorkflowNameDialog({
    mode: 'asset',
    groupId,
    initialName: `工作流片段 · ${subgraph.groupLabel}`,
    previewUrl: context.resolveSubgraphPreviewImageUrl(subgraph.nodes),
  })
}

export const createGroupWorkflowAction: GroupSelectionActionModule = {
  // 保存能力可能在按钮展示后变化，执行前继续复核当前可用性。
  execute: context => {
    if (context.canSaveSelectedGroupWorkflow) runCreateGroupWorkflowAction(context)
  },
}
