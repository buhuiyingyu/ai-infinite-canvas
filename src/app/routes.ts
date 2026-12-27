export const AUTH_ERROR_PATH = '/error'
export const STUDIO_PATH = '/studio'
export const USAGE_PATH = '/usage'
export const GITHUB_OAUTH_CALLBACK_PATH = '/oauth/github'

// 生成 Studio 的项目、画布、会话地址；创建入口直接传入接口返回的三个 ID。
export function buildStudioUrl(input?: string | null | {
  projectId?: string | null
  flowId?: string | null
  sessionId?: string | null
}): string {
  const options = typeof input === 'string' || input == null
    ? { projectId: input }
    : input
  const params = new URLSearchParams()
  if (options.projectId) params.set('projectId', options.projectId)
  if (options.flowId) params.set('flowId', options.flowId)
  if (options.sessionId) params.set('sessionId', options.sessionId)
  const search = params.toString()
  return search ? `${STUDIO_PATH}?${search}` : STUDIO_PATH
}
