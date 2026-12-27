// 统一 Chat 的浏览器存储作用域，只读取本版本格式，不迁移旧开发数据。
import { useAuth } from '@/stores/authStore'

const volatileValues = new Map<string, unknown>()
const volatileBaselines = new Map<string, string | null | undefined>()

// 返回当前身份的存储前缀；身份未就绪时不读取其他用户数据。
export function chatStorageKey(category: string, ...ids: string[]): string {
  const user = useAuth.getState().user
  return `muse.chat.v4:${JSON.stringify([user?.tenant_id ?? '', user?.id ?? '', category, ...ids])}`
}

// 读取失败与 JSON 损坏分别保留标记，消费者不能把无法读取解释为没有记录。
export function readChatStorage(key: string): unknown {
  if (volatileValues.has(key)) {
    try {
      const remote = localStorage.getItem(key)
      if (remote !== volatileBaselines.get(key)) return { conflictingStorage: true, local: volatileValues.get(key), remote }
    } catch { /* 存储仍不可读时保留内存副本，不假定其他窗口没有更新。 */ }
    return volatileValues.get(key)
  }
  let raw: string | null
  try { raw = localStorage.getItem(key) } catch { return { unavailableStorage: true } }
  try { return JSON.parse(raw ?? 'null') } catch { return { invalidStorage: true, raw } }
}

// 关键恢复记录只在内存中时向界面报告，不能承诺刷新后仍可恢复。
export function isChatStorageVolatile(key: string): boolean { return volatileValues.has(key) }

// 明确报告持久化失败，调用者仍可保留内存事务副本并提示刷新风险。
export function writeChatStorage(key: string, value: unknown): boolean {
  try { localStorage.setItem(key, JSON.stringify(value)); volatileValues.delete(key); volatileBaselines.delete(key); return true }
  catch {
    if (!volatileValues.has(key)) {
      try { volatileBaselines.set(key, localStorage.getItem(key)) } catch { volatileBaselines.set(key, undefined) }
    }
    volatileValues.set(key, value)
    return false
  }
}
