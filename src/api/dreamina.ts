// 提供 Dreamina 账号管理与项目绑定接口。
import { request } from '@/api/client'
import type { DreaminaAccountDto, DreaminaAccountProbeDto, DreaminaProjectBindingDto } from '@/api/types'

export function listDreaminaAccounts() {
  return request<DreaminaAccountDto[]>({ url: '/dreamina/accounts' })
}

export function upsertDreaminaAccount(payload: {
  id?: string
  label: string
  cliPath?: string | null
  enabled?: boolean
  meta?: unknown
}) {
  return request<DreaminaAccountDto>({ url: '/dreamina/accounts', method: 'POST', data: payload })
}

export async function deleteDreaminaAccount(accountId: string): Promise<void> {
  await request({ url: `/dreamina/accounts/${encodeURIComponent(accountId)}`, method: 'DELETE' })
}

export function probeDreaminaAccount(accountId: string) {
  return request<DreaminaAccountProbeDto>({ url: `/dreamina/accounts/${encodeURIComponent(accountId)}/probe`, method: 'POST' })
}

export function importDreaminaLoginResponse(accountId: string, loginResponseJson: string) {
  return request<DreaminaAccountProbeDto>({
    url: `/dreamina/accounts/${encodeURIComponent(accountId)}/import-login`,
    method: 'POST',
    data: { loginResponseJson },
  })
}

export function getDreaminaProjectBinding(projectId: string) {
  return request<DreaminaProjectBindingDto | null>({ url: `/dreamina/projects/${encodeURIComponent(projectId)}/binding` })
}

export function upsertDreaminaProjectBinding(projectId: string, payload: {
  accountId: string
  enabled?: boolean
  defaultModelVersion?: string | null
  defaultRatio?: string | null
  defaultResolutionType?: string | null
  defaultVideoResolution?: string | null
}) {
  return request<DreaminaProjectBindingDto>({
    url: `/dreamina/projects/${encodeURIComponent(projectId)}/binding`, method: 'PUT', data: payload,
  })
}

export async function deleteDreaminaProjectBinding(projectId: string): Promise<void> {
  await request({ url: `/dreamina/projects/${encodeURIComponent(projectId)}/binding`, method: 'DELETE' })
}
