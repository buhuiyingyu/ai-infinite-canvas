// 按资源 Store 的并发上限执行批处理；待执行任务只存于本模块队列。
import { useResourceRuntimeStore } from '@/stores/resourceRuntimeStore'

type BatchJobTask = {
  execute: () => Promise<unknown>
  reject: (reason?: unknown) => void
  resolve: (value: unknown) => void
}

const pendingBatchJobs: BatchJobTask[] = []

// 用微任务启动下一批，任务完成或失败后均继续调度。
function scheduleBatchQueueFlush(): void {
  queueMicrotask(() => {
    void flushBatchQueue()
  })
}

// 有空闲并发槽才取出任务；finally 释放槽位，失败不会阻塞后续任务。
async function flushBatchQueue(): Promise<void> {
  const state = useResourceRuntimeStore.getState()
  if (state.activeBatchJobs >= state.maxConcurrentBatchJobs) return
  const nextJob = pendingBatchJobs.shift()
  if (!nextJob) return

  useResourceRuntimeStore.setState({ activeBatchJobs: state.activeBatchJobs + 1 })
  try {
    const result = await nextJob.execute()
    nextJob.resolve(result)
  } catch (error) {
    nextJob.reject(error)
  } finally {
    const latest = useResourceRuntimeStore.getState()
    useResourceRuntimeStore.setState({ activeBatchJobs: Math.max(0, latest.activeBatchJobs - 1) })
    scheduleBatchQueueFlush()
  }
}

// 将任务放入共享队列，向调用方透传原结果或错误。
export function runBatchProcessingJob<T>(execute: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    pendingBatchJobs.push({
      execute: async () => execute(),
      resolve: (value: unknown) => resolve(value as T),
      reject,
    })
    scheduleBatchQueueFlush()
  })
}
