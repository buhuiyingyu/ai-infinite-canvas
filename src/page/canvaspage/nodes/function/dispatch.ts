import { toast } from '@/components/toast'
import type { NodeActionContext, NodeActionModule, ToolbarLeafAction } from './types'

// 同一节点的同一动作执行期间拒绝重复点击，完成或失败后释放。
const pending = new Set<string>()
// 直接调用按钮绑定的处理文件，统一保留只读、防重和异常提示。
export async function dispatchNodeAction(context: NodeActionContext, action: Pick<ToolbarLeafAction<NodeActionModule>, 'id' | 'handlerFile'>): Promise<void> {
  if (context.viewOnly) {
    toast('只读模式不可操作', 'warning')
    return
  }
  if (!action.handlerFile.execute) { toast(`未注册的节点动作：${action.id}`, 'warning'); return }
  const key = JSON.stringify([context.nodeId, action.id])
  if (pending.has(key)) return
  pending.add(key)
  try {
    await action.handlerFile.execute(context, action)
  } catch (error: unknown) {
    toast(error instanceof Error ? error.message : '节点操作失败', 'error')
  } finally {
    pending.delete(key)
  }
}

