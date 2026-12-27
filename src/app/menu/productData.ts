// 直接消费产品门户数据，只保留导航安全与权限保护。
import type { PortalGroup, PortalProductsResponse } from '@/api/portalProducts'

// 原样返回产品组；名称、描述和其他展示字段不作类型或必填检查。
export function parsePortalProductsData(data: unknown): PortalGroup[] {
  const { groups } = data as PortalProductsResponse['data']
  for (const group of groups) for (const product of group.products) {
    if (!/^\/(?!\/)[^\\\x00-\x1f]*$/.test(product.entry_path)) throw new Error('产品链接不安全')
    // 权限不能按字符串真假解释，避免把字符串 false 当成可访问。
    if (product.allowed !== true && product.allowed !== false) throw new Error('产品权限无效')
  }
  return groups
}
