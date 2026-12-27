// 使用与 404 页面一致的卡片样式展示菜单明确拒绝的页面入口。
import { ErrorPageCard } from './ErrorPageCard'

// 保留当前地址展示 403 卡片；没有可访问入口时不显示返回按钮。
export default function ForbiddenPage({ landingPath }: { landingPath: string | null }) {
  return <ErrorPageCard code="403" title="暂无权限" description="抱歉，你无权访问该页面" landingPath={landingPath} />
}
