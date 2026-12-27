// 定义项目与项目画布的普通请求及服务端原始入出参。
import { request, requestEnvelope } from '@/api/client'
import type { ProjectDto } from '@/api/types'

export type CreatedProjectDto = {
  operationId: string
  id: string
  name: string | null
  version: number
  createdAt: string
  flowData: Array<{
    flowId: string
    flowName: string
    version: number
    sessionList: Array<{ sessionId: string; name: string }>
  }>
}
export type CreatedProjectResponse = { code: number; message: string; data: CreatedProjectDto }
export type ProjectPageItem = ProjectDto & {
  version: number
  coverView: { assetId?: string | null; url?: string | null; thumbnailUrl?: string | null } | null
  flowData: Array<{ flowId: string; flowName: string; version: number; sessionList: Array<{ sessionId: string; name?: string }> }>
}
export type FlowSessionBindRequest = { operationId: string; sessionId: string; name?: string }
export type FlowSessionBindReceipt = {
  operationId: string; flowId: string; sessionId: string; name: string; version: number | null
}
export type AcProjectDetail = Omit<ProjectPageItem, 'flowData'> & {
  flows: { items: Array<{
    flowId: string; projectId: string; name: string; version: number; createdAt: string; updatedAt: string
    sessions: { items: Array<{ sessionId: string; name: string; version: number; createdAt: string; updatedAt: string }> }
  }> }
}

/** 保存 BFF 分配的会话；重试必须复用完整绑定正文。 */
export async function bindFlowSession(flowId: string, payload: FlowSessionBindRequest): Promise<FlowSessionBindReceipt> {
  const response = await requestEnvelope<{ code: number; data: FlowSessionBindReceipt }>({
    baseURL: '', url: `/asset/v1/flows/${encodeURIComponent(flowId)}/sessions/bind`, method: 'POST', data: payload,
  })
  return response.data
}

/** 读取 AC 项目详情及全部画布、会话目录。 */
export async function getAcProjectDetail(projectId: string, signal?: AbortSignal): Promise<AcProjectDetail> {
  const response = await requestEnvelope<{ code: number; data: AcProjectDetail }>({
    baseURL: '', url: `/asset/v1/projects/${encodeURIComponent(projectId)}`, signal,
  })
  return response.data
}

export type ProjectPageRequest = { name?: string; cursor?: string; size: number }
export type ProjectPageResponse = { code: number; message: string; data: { items: ProjectPageItem[]; nextCursor: string | null } }
export type ProjectMutationRequest = { operationId: string; version: number }
export type ProjectRenameRequest = ProjectMutationRequest & { name: string }
type ProjectMutationResponse = { code: number; message: string }

/** 创建真实项目；只发送操作 ID 和名称，成功回执直接交给调用方使用。 */
export function postCreateProject(payload: { operationId: string; name: string }): Promise<CreatedProjectResponse> {
  return requestEnvelope<CreatedProjectResponse>({
    baseURL: '', url: '/asset/v1/projects', method: 'POST', data: { operationId: payload.operationId, name: payload.name },
  })
}

/** 按名称和游标读取项目，直接保留接口 version；首批省略 cursor，不生成旧版本字段。 */
export async function getProjectPage(payload: ProjectPageRequest, signal?: AbortSignal): Promise<ProjectPageResponse['data']> {
  const response = await requestEnvelope<ProjectPageResponse>({
    baseURL: '', url: '/asset/v1/projects/page', method: 'POST', data: payload, signal,
  })
  if (!response.data || !Array.isArray(response.data.items) ||
    (response.data.nextCursor !== null && typeof response.data.nextCursor !== 'string')) {
    throw new Error('项目列表响应格式无效')
  }
  return response.data
}

/** 只提交 version、操作 ID 和名称，不透传旧版本字段或额外运行态。 */
export function renameProject(projectId: string, payload: ProjectRenameRequest): Promise<ProjectMutationResponse> {
  return requestEnvelope({
    baseURL: '', url: `/asset/v1/projects/${encodeURIComponent(projectId)}`, method: 'PUT',
    data: { operationId: payload.operationId, version: payload.version, name: payload.name },
  })
}

/** 请求复制项目。 */
export function cloneProject(projectId: string, newName?: string): Promise<ProjectDto> {
  return request<ProjectDto>({
    url: `/projects/${encodeURIComponent(projectId)}/clone`, method: 'POST', data: { name: newName },
  })
}

/** 按读取版本软删除项目；DELETE 正文只携带 operationId 和 version。 */
export function deleteProject(projectId: string, payload: ProjectMutationRequest): Promise<ProjectMutationResponse> {
  return requestEnvelope({
    baseURL: '', url: `/asset/v1/projects/${encodeURIComponent(projectId)}`, method: 'DELETE',
    data: { operationId: payload.operationId, version: payload.version },
  })
}
