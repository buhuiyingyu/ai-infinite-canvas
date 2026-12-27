// 向组节点顶部工具栏传递画布维护的组动作执行入口和运行状态。
import { createContext } from 'react'
import type { GroupSelectionActionModule, ToolbarLeafAction } from './function/types'

export type GroupActionExecutor = {
  execute: (action: ToolbarLeafAction<GroupSelectionActionModule>) => void
  runningGroupId: string | null
  selectedGroupId: string | null
}

export const GroupActionExecutorContext = createContext<GroupActionExecutor | null>(null)
