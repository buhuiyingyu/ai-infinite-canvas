// 处理 Vite 开发和预览服务中的应用基址规范化与未知页面导航，保留接口与登录路径。
import type { Connect } from 'vite'

// 为 /design 入口补齐末尾斜杠，其他未知页面进入 404；接口、资源及登录请求交给原处理器。
export function createPageRedirect(proxyPrefixes: string[]): Connect.NextHandleFunction {
  return (req, res, next) => {
    const url = new URL(req.url ?? '/', 'http://localhost')
    const path = url.pathname
    const isApi = proxyPrefixes.some(prefix => path === prefix.slice(0, -1) || path.startsWith(prefix))
    const isDocument = req.headers.accept?.includes('text/html') &&
      (!req.headers['sec-fetch-dest'] || req.headers['sec-fetch-dest'] === 'document')

    // 只处理浏览器页面导航，避免把接口 404 或资源加载失败变成页面跳转。
    if (req.method !== 'GET' || !isDocument || isApi || path === '/' ||
      path.startsWith('/design/') || path === '/user' || path.startsWith('/user/')) {
      next()
      return
    }

    // 应用入口补斜杠时保留查询参数，避免导航携带的信息丢失。
    res.writeHead(302, { Location: path === '/design' ? `/design/${url.search}` : '/design/404' })
    res.end()
  }
}
