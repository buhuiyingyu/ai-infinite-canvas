// 保存画布 Job 的可见查询状态；持久恢复身份由画布 Job 日志负责。
import { create } from 'zustand'

export type CanvasJobRecord = {
  jobId: string
  // 固定节点的任务经查询确认后保留原节点身份，供清单在画布重试换绑后区分尝试。
  nodeId?: string
  kind?: string
  toolCallId?: string
  state?: string
  progress?: number
  error?: string
  syncError?: string
}
type CanvasJobState = {
  records: Record<string, CanvasJobRecord>
  upsert: (key: string, patch: CanvasJobRecord) => void
  remove: (keys: string[]) => void
}

// 创建共享 Job 状态表，结果节点由画布 Store 持有。
export const useCanvasJobStore = create<CanvasJobState>(set => ({
  records: {},
  // 合并同一 Job 的展示与查询状态，查询错误只影响同步提示。
  upsert: (key, patch) => set(state => ({ records: { ...state.records, [key]: { ...state.records[key], ...patch } } })),
  // 一次移除当前画布确认不存在的任务，保留其他作用域的同名记录。
  remove: keys => set(state => {
    const records = { ...state.records }
    for (const key of keys) delete records[key]
    return { records }
  }),
}))
