// 处理组选区“更多”菜单中的紧凑排序事件。
import { useRFStore } from '@/stores/canvasStore'
import type { GroupLayoutScope, GroupSelectionActionModule } from './types'

// 只对当前选中的单个组执行整组紧凑排序。
export function runGroupGridLayoutAction(layoutScope: GroupLayoutScope): void {
  if (layoutScope) useRFStore.getState().arrangeGroupChildren(layoutScope.groupId, 'grid')
}

export const groupGridLayoutAction: GroupSelectionActionModule = {
  execute: context => runGroupGridLayoutAction(context.layoutScope),
}
