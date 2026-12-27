// 管理浏览器 Token 和当前用户运行态；用户资料以 me 接口为唯一来源。
import { create } from 'zustand'
import type { CurrentUserResponse } from '@/api/auth'

export type User = Pick<CurrentUserResponse['data'], 'id' | 'tenant_id' | 'username'>

const ACCESS_TOKEN_KEY = 'access_token'

type AuthState = {
  token: string | null
  user: User | null
  userLoading: boolean
  sessionVersion: number
  setToken: (token: string) => void
  setUser: (user: CurrentUserResponse['data']) => void
  finishUserLoading: () => void
  clear: () => void
}

const initialToken = getAuthToken()

export const useAuth = create<AuthState>((set) => ({
  token: initialToken,
  user: null,
  userLoading: Boolean(initialToken),
  sessionVersion: 0,
  // 刷新 Token 时保留已经由 me 获取的用户资料。
  setToken: (token) => {
    try { localStorage.setItem(ACCESS_TOKEN_KEY, token) } catch {}
    set({ token })
  },
  // 只保留跨页面和异步作用域使用的身份字段，完整 me 响应不进入全局状态。
  setUser: (user) => set({ user: { id: user.id, tenant_id: user.tenant_id, username: user.username }, userLoading: false }),
  // 非鉴权错误结束加载后保留无用户状态。
  finishUserLoading: () => set({ userLoading: false }),
  // 清除会话并使进行中的 me 响应失效。
  clear: () => {
    try { localStorage.removeItem(ACCESS_TOKEN_KEY) } catch {}
    set((state) => ({ token: null, user: null, userLoading: false, sessionVersion: state.sessionVersion + 1 }))
  },
}))

// 从 localStorage 读取唯一的持久化 Token；存储不可用时不提供替代来源。
export function getAuthToken(): string | null {
  if (typeof window === 'undefined') return null
  try { return window.localStorage.getItem(ACCESS_TOKEN_KEY)?.trim() || null } catch { return null }
}
