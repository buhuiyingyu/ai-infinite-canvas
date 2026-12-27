// 处理组选区工具条中的整组执行，包括任务节点收集和执行状态清理。
import { toast } from '@/components/toast'
import { useRFStore } from '@/stores/canvasStore'
import { runFlowDag } from '../../runner/dag'
import type { GroupSelectionActionModule } from './types'

// 校验目标组后执行直属任务，并在成功或失败时恢复按钮运行态。
export async function runSelectedGroupAction(groupId: string, runningGroupId: string | null, setRunningGroupId: (id: string | null) => void): Promise<void> {
  if (runningGroupId) return
  const stateNodes = useRFStore.getState().nodes
  const group = stateNodes.find(node => node.id === groupId && node.type === 'groupNode')
  if (!group) {
    toast('未找到目标分组', 'error')
    return
  }
  // 当前图格式仅允许一层分组，执行范围就是该组的直属任务节点。
  const nodeIds = stateNodes.filter(node => node.parentId === groupId && node.type === 'taskNode').map(node => node.id)
  if (!nodeIds.length) {
    toast('组内没有可执行任务节点', 'info')
    return
  }
  setRunningGroupId(groupId)
  try {
    await runFlowDag(1, useRFStore.getState, useRFStore.setState, { only: new Set(nodeIds) })
    toast(`已触发组内 ${nodeIds.length} 个节点执行`, 'success')
  } catch (error) {
    console.error(error)
    toast('组内一键执行失败', 'error')
  } finally {
    setRunningGroupId(null)
  }
}

export const selectedGroupAction: GroupSelectionActionModule = {
  // 组可能在按钮展示后被取消选中，点击时再次确认只有一个目标组。
  execute: context => context.selectedGroupIds.length === 1
    ? runSelectedGroupAction(context.selectedGroupIds[0], context.runningGroupId, context.setRunningGroupId)
    : undefined,
}
