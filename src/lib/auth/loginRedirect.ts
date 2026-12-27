// 为登录跳转构造携带当前完整页面地址的同站点 URL。

// 将路径、查询参数和锚点一并写入 redirect；URLSearchParams 负责参数编码。
export function buildLoginUrl(): string {
  const url = new URL('/user/login', window.location.origin)
  url.searchParams.set('redirect', window.location.href)
  return `${url.pathname}${url.search}`
}
