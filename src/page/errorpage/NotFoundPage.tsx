// 展示应用内未匹配页面路径的提示；存在获准入口时提供返回链接。
import { useMenu } from '@/app/menu/MenuProvider'
import { ErrorPageCard } from './ErrorPageCard'

// 提示当前页面不存在；菜单没有获准入口时隐藏返回链接。
export default function NotFoundPage() {
  const { landingPath } = useMenu()
  return (
    <ErrorPageCard
      code="404"
      title="页面不存在"
      description={landingPath ? '当前地址没有对应的页面，请检查链接或返回工作区。' : '当前地址没有对应的页面，请检查链接。'}
      landingPath={landingPath}
    />
  )
}
