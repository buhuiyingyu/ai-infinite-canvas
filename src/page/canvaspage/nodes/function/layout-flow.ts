// 处理组选区“更多”菜单中的链路排序事件。
import { useRFStore } from '@/stores/canvasStore'
import type { GroupLayoutScope, GroupSelectionActionModule } from './types'

// 只对当前选中的单个组执行整组链路排序。
export function runGroupFlowLayoutAction(layoutScope: GroupLayoutScope): void {
  if (layoutScope) useRFStore.getState().arrangeGroupChildren(layoutScope.groupId, 'flow')
}

export const groupFlowLayoutAction: GroupSelectionActionModule = {
  execute: context => runGroupFlowLayoutAction(context.layoutScope),
}
