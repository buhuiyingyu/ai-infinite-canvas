import { useRFStore } from '@/stores/canvasStore'
import { useUIStore } from '@/stores/uiStore'
import type { GroupSelectionActionModule } from './types'

// 仅解散当前唯一选中的组，与其他组按钮共用画布执行上下文。
export const ungroupAction: GroupSelectionActionModule = {
  execute: context => {
    // 点击时再次读取只读状态，避免展示后权限变化仍执行解组。
    if (useUIStore.getState().viewOnly) return
    if (context.selectedGroupIds.length === 1) useRFStore.getState().ungroupGroupNode(context.selectedGroupIds[0])
  },
}

