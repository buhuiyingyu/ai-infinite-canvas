// 将生成节点复制为空结果副本，等待用户在副本操作区手动发送。
import { useRFStore } from '@/stores/canvasStore'
import type { NodeActionModule } from './types'

export const regenerateAction: NodeActionModule = {
  // 只完成副本与连线的图事务；选择、聚焦和自动保存沿用 Store 的既有处理。
  execute(context) {
    useRFStore.getState().regenerateNode(context.nodeId)
  },
}
