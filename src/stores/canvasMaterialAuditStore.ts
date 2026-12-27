// 保存节点审核的浏览器状态；按项目、画布、目标节点隔离，不进入图数据、撤销或持久化。
import { create } from 'zustand'
import type { ChatAuditResult } from '@/page/canvaspage/chat/chatAssetRegistration'

export type CanvasMaterialAuditState = {
  projectId: string
  flowId: string
  byUrl: Record<string, ChatAuditResult>
  controller: AbortController | null
}

export const useCanvasMaterialAuditStore = create<Record<string, CanvasMaterialAuditState>>(() => ({}))

// 与节点提交身份一致，避免不同画布中同名节点共享审核结果。
export function canvasMaterialAuditKey(projectId: string | null | undefined, flowId: string | null | undefined, nodeId: string): string {
  return JSON.stringify([projectId, flowId, nodeId])
}

// 离开画布时取消未完成审核并释放缓存；收起节点输入框不触发此清理。
export function clearCanvasMaterialAudits(projectId: string | null | undefined, flowId: string | null | undefined): void {
  const remaining = { ...useCanvasMaterialAuditStore.getState() }
  for (const [key, value] of Object.entries(remaining)) {
    if (value.projectId !== projectId || value.flowId !== flowId) continue
    value.controller?.abort()
    delete remaining[key]
  }
  useCanvasMaterialAuditStore.setState(remaining, true)
}
