// 单测中的原生锁替身：按名称串行排队，非排队命令在忙碌时收到空锁。
import { vi } from 'vitest'

// 每项测试独立创建锁队列，不在生产环境提供无锁兼容路径。
export function installChatWindowLocks(): void {
  const tails = new Map<string, Promise<unknown>>()
  // 模拟浏览器按锁名串行执行回调，异常不阻塞后续排队事务。
  const request = vi.fn((name: string, options: LockOptions, callback: (lock: Lock | null) => unknown) => {
    const previous = tails.get(name)
    if (previous && options.ifAvailable) return Promise.resolve(callback(null))
    const task = Promise.resolve(previous).catch(() => {}).then(() => callback({ name, mode: 'exclusive' } as Lock))
    tails.set(name, task)
    void task.finally(() => { if (tails.get(name) === task) tails.delete(name) }).catch(() => {})
    return task
  })
  Object.defineProperty(navigator, 'locks', { configurable: true, value: { request } })
}
