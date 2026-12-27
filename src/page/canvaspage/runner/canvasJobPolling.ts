// 按画布合并 Job 查询；统一请求时序，分别维护每项完成、错误和取消生命周期。
import { queryCanvasJobs, type CanvasJobItem } from '@/api/canvasGeneration'

export type CanvasJobQueryResult<T> = { value: T; item: CanvasJobItem }
type PendingJob<T> = { jobId: string; value: T; completion: Promise<void>; finish: () => void }
type PollingOptions<T> = {
  flowId: string
  active: (value: T) => boolean
  apply: (results: CanvasJobQueryResult<T>[]) => Map<T, unknown>
  notFound: (jobIds: string[]) => void
  error: (value: T, error: unknown) => void
  idle: () => void
}

// 仅接受查询响应中与本次画布和任务同时匹配的明确缺失项，不能根据错误文案或空列表推断。
export function hasJobNotFound(response: Awaited<ReturnType<typeof queryCanvasJobs>>, flowId: string, jobId: string): boolean {
  return response.not_found.some(item => item.flow_id === flowId && item.job_id === jobId)
}

// 为一个身份作用域建立调度器；业务上下文仅在内存传递，不进入查询正文或恢复日志。
export function createCanvasJobPolling<T>(options: PollingOptions<T>) {
  const pending = new Map<string, PendingJob<T>>()
  let timer: ReturnType<typeof setTimeout> | undefined
  let controller: AbortController | undefined
  let closed = false

  // 队列清空即释放计时器和在途请求；主动退出不能记录为查询错误。
  function closeIfEmpty(): void {
    if (pending.size || closed) return
    closed = true
    clearTimeout(timer)
    controller?.abort()
    options.idle()
  }

  // 只完成当前登记，避免迟到请求结束后来恢复的同名任务。
  function finish(job: PendingJob<T>): void {
    if (pending.get(job.jobId) !== job) return
    pending.delete(job.jobId)
    job.finish()
    closeIfEmpty()
  }

  // 节点删除、任务替换、用户或画布切换时及时结束本地等待，不取消后台生成。
  function prune(): void {
    for (const job of pending.values()) if (!options.active(job.value)) finish(job)
  }

  // 查询失败只作用于请求快照中的存活任务，保留后加入任务的独立生命周期。
  function fail(job: PendingJob<T>, error: unknown): void {
    if (pending.get(job.jobId) !== job || !options.active(job.value)) { finish(job); return }
    try { options.error(job.value, error) } finally { finish(job) }
  }

  // 固定窗口不随新回执延后；下一轮只在上一轮完成后安排，避免慢请求重叠。
  function schedule(delay: number): void {
    if (!closed && timer === undefined && !controller) timer = setTimeout(() => {
      timer = undefined
      void poll()
    }, delay)
  }

  // 只清理本次仍在等待且明确不存在的任务；单纯缺项继续走查询错误，其他项独立回写。
  async function poll(): Promise<void> {
    prune()
    if (closed) return
    const batch = [...pending.values()]
    controller = new AbortController()
    try {
      const response = await queryCanvasJobs(options.flowId, batch.map(job => job.jobId), controller.signal)
      if (closed) return
      prune()
      const byId = new Map(response.items.filter(item => item.flow_id === options.flowId).map(item => [item.job_id, item]))
      const found: Array<{ job: PendingJob<T>; item: CanvasJobItem }> = []
      const missing: PendingJob<T>[] = []
      for (const job of batch) {
        if (pending.get(job.jobId) !== job) continue
        const item = byId.get(job.jobId)
        if (item) found.push({ job, item })
        else if (hasJobNotFound(response, options.flowId, job.jobId)) missing.push(job)
        else fail(job, new Error('Job 查询暂未返回目标任务'))
      }
      if (missing.length) {
        options.notFound(missing.map(job => job.jobId))
        missing.forEach(finish)
      }
      const errors = options.apply(found.map(({ job, item }) => ({ value: job.value, item })))
      for (const { job, item } of found) {
        if (errors.has(job.value)) fail(job, errors.get(job.value))
        else if (item.state === 'success' || item.state === 'failed' || item.state === 'cancelled') finish(job)
      }
    } catch (error) {
      if (!closed) for (const job of batch) fail(job, error)
    } finally {
      controller = undefined
      if (!closed) { prune(); schedule(3000) }
    }
  }

  // 重复回执复用原 Promise；首批收集 50ms，已有轮询中的新任务加入下一轮。
  function add(jobId: string, value: T): Promise<void> {
    const previous = pending.get(jobId)
    if (previous) return previous.completion
    let resolve!: () => void
    const completion = new Promise<void>(finish => { resolve = finish })
    pending.set(jobId, { jobId, value, completion, finish: resolve })
    schedule(50)
    return completion
  }

  // 主动重试只撤销对应登记；同 ID 再入队也是新登记，旧批次响应不能命中它。
  function remove(jobId: string): void {
    const job = pending.get(jobId)
    if (job) finish(job)
  }

  return { add, prune, remove }
}
