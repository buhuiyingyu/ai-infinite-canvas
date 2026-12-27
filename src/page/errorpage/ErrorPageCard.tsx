// 统一路由错误与启动失败页面的卡片布局，返回地址由调用方按菜单权限提供。
import { Link } from 'react-router'
import { Card } from '@/components/ui/card'
import { buttonVariants } from '@/components/ui/button'

type ErrorPageCardProps = {
  title: string
  description: string
  code?: '403' | '404'
  landingPath?: string | null
}

// 路由错误展示状态码和可用的返回入口，启动失败保留紧凑间距和即时播报。
export function ErrorPageCard({ code, title, description, landingPath }: ErrorPageCardProps) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-6 text-foreground" role={code ? undefined : 'alert'}>
      <Card className={code ? 'w-full max-w-md space-y-4 p-8 text-center' : 'w-full max-w-md space-y-3 p-8 text-center'}>
        {code && <p className="text-5xl font-semibold text-primary" aria-hidden="true">{code}</p>}
        <h1 className="text-xl font-semibold">{title}</h1>
        <p className="text-sm leading-6 text-muted-foreground">{description}</p>
        {landingPath && <Link to={landingPath} className={buttonVariants({ className: 'min-h-11' })}>返回工作区</Link>}
      </Card>
    </main>
  )
}
