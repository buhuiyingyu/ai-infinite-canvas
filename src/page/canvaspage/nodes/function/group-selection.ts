// 处理节点多选工具条的打组动作。
import { useRFStore } from '@/stores/canvasStore'
import type { GroupSelectionActionModule } from './types'

export const groupSelectionAction: GroupSelectionActionModule = {
  // 工具条按选区控制入口，执行时由画布状态复核只读权限和当前成员。
  execute() {
    useRFStore.getState().addGroupForSelection()
  },
}

