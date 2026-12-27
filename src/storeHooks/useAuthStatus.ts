// 为应用入口组合读取当前身份状态。
import { useShallow } from 'zustand/react/shallow'
import { useAuth } from '@/stores/authStore'

// 只订阅路由鉴权需要的 Token、用户及会话版本。
export const useAuthStatus = () => useAuth(useShallow((state) => ({
  token: state.token,
  user: state.user,
  userLoading: state.userLoading,
  sessionVersion: state.sessionVersion,
})))
