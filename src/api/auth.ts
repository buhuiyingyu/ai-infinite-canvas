// 提供当前用户信息接口及其响应类型；HTTP 401 由共用请求封装处理。
import { requestEnvelope } from '@/api/client'

export type CurrentUserRole = {
  name: string
  status: number
  remark: string | null
  id: string
  created_time: string
  updated_time: string | null
}

export type CurrentUserResponse = {
  code: number
  msg: string
  data: {
    username: string
    id: string
    uuid: string
    email: string
    status: number
    identities: number
    tenant_id: string
    is_multi_login: number
    fake_password: number
    join_time: string
    last_login_time: string
    roles: CurrentUserRole[]
    manager_tenant: {
      id: string
      name: string
      address: string
      remark: string
      status: number
      join_time: string
      created_time: string
      manager_id: string
    }
  }
}

// 按后端完整路径获取当前用户；覆盖默认基址，避免重复拼接 /api。
export function getCurrentUser(): Promise<CurrentUserResponse> {
  return requestEnvelope<CurrentUserResponse>({ baseURL: '', url: '/api/v1/func/users/me', method: 'GET' })
}
