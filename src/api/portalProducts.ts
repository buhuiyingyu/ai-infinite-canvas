// 定义产品门户接口及分组、产品字段。
import { requestEnvelope } from '@/api/client'

export type PortalProduct = {
  product_code: string
  name: string
  description: string | null
  entry_path: string
  allowed: boolean
  blocked_reason: string | null
}

export type PortalGroup = { code: string; name: string; products: PortalProduct[] }

export type PortalProductsResponse = { code: number; msg: string; data: { groups: PortalGroup[] } }

// 读取同域完整接口路径并返回原始响应；由弹窗关闭或卸载时取消未完成请求。
export function getPortalProducts(signal: AbortSignal): Promise<PortalProductsResponse> {
  return requestEnvelope<PortalProductsResponse>({
    baseURL: '',
    url: '/sb-server/client/v1/portal/products',
    method: 'GET',
    signal,
  }, { requireMsg: true, invalidMessage: '产品列表响应格式错误', failureMessage: '产品列表加载失败' })
}
