// 展示应用启动时当前用户查询失败的独立错误页面。
import { ErrorPageCard } from './ErrorPageCard'

// 仅说明当前用户信息加载异常，不提供会触发重复请求的页面操作。
export default function CurrentUserErrorPage() {
  return <ErrorPageCard title="用户信息加载失败" description="无法获取当前用户信息，请稍后刷新页面。" />
}
