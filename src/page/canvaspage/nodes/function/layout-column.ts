// 处理组选区“更多”菜单中的单列排序事件。
import { useRFStore } from '@/stores/canvasStore'
import type { GroupLayoutScope, GroupSelectionActionModule } from './types'

// 只对当前选中的单个组执行整组单列排序。
export function runGroupColumnLayoutAction(layoutScope: GroupLayoutScope): void {
  if (layoutScope) useRFStore.getState().arrangeGroupChildren(layoutScope.groupId, 'column')
}

export const groupColumnLayoutAction: GroupSelectionActionModule = {
  execute: context => runGroupColumnLayoutAction(context.layoutScope),
}
