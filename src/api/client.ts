// 公共请求、身份拦截与错误处理；业务接口各自声明完整路径。
import axios, { type AxiosError, type AxiosRequestConfig, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios'
import { toast } from '@/components/toast'
import { getAuthToken, useAuth } from '@/stores/authStore'
import { buildLoginUrl } from '@/lib/auth/loginRedirect'

const viteEnv = (import.meta.env || {}) as Record<string, unknown>
export const API_BASE =
  (typeof viteEnv.VITE_API_BASE === 'string' && viteEnv.VITE_API_BASE.trim()) ||
  '/api'

let lastUnauthorizedNotice = 0
let refreshPromise: Promise<string> | null = null
let redirectingToLogin = false

type AuthRetryConfig = InternalAxiosRequestConfig & { _authRetried?: boolean }

export const client = axios.create({ baseURL: API_BASE })

client.interceptors.request.use((config) => {
  if (typeof window !== 'undefined') {
    // 所有业务请求统一使用发起时的页面路径，并覆盖调用方残留的菜单头。
    config.headers.set('x-menu-path', window.location.pathname)
  }
  // access_token 是唯一请求身份；覆盖调用方旧的 Authorization，缺失时移除它。
  const token = getAuthToken()
  if (token) {
    config.headers.set('Authorization', `Bearer ${token}`)
  } else {
    config.headers.delete('Authorization')
  }
  return config
})

client.interceptors.response.use((response) => {
  if (response.status === 401) return recoverUnauthorized(response.config, response)
  return response
}, (error) => {
  // Axios 默认英文错误改为页面可读提示；原始异常留作诊断，服务端业务消息仍优先。
  if (axios.isAxiosError(error)) {
    const message = error.code === 'ERR_CANCELED' ? '请求已取消'
      : error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT' ? '请求超时，请重试'
        : error.response ? `请求失败（HTTP ${error.response.status}）` : '网络请求失败，请检查网络后重试'
    error.cause ??= new Error(error.message)
    error.message = message
  }
  if (axios.isAxiosError(error) && error.response) {
    error.status = error.response.status
  }
  if (axios.isAxiosError(error) && error.response?.data && typeof error.response.data === 'object') {
    const body = error.response.data as Record<string, unknown>
    // 兼容已存在的三字段响应和直接返回 message/error 的服务。
    const message = [body.msg, body.message, body.error].find((value) => typeof value === 'string' && value.trim())
    if (typeof message === 'string' && message.trim()) error.message = message
    if (typeof body.code === 'string' || typeof body.code === 'number') Object.assign(error, { code: body.code })
    Object.assign(error, { details: body.details, progress: body.progress })
  }
  if (axios.isAxiosError(error) && error.response?.status === 401) {
    return recoverUnauthorized(error.config, error)
  }
  return Promise.reject(error)
})

// 刷新失败或重试仍为 401 时先记录当前完整地址，再清理身份并只跳转一次。
function handleUnauthorized() {
  if (redirectingToLogin) return
  redirectingToLogin = true
  const loginUrl = typeof window !== 'undefined' ? buildLoginUrl() : null
  const { clear } = useAuth.getState()
  clear()
  const now = Date.now()
  if (now - lastUnauthorizedNotice > 2000) {
    lastUnauthorizedNotice = now
    toast('登录状态已过期，请重新登录', 'error')
  }
  if (loginUrl) window.location.assign(loginUrl)
}

// 用当前 Bearer Token 刷新；独立 Axios 请求避免刷新失败再次进入本实例的拦截器。
async function refreshAccessToken(): Promise<string> {
  const oldToken = getAuthToken()
  const response = await axios.post<{ code: number; data?: { access_token?: string } }>(
    '/v1/auth/token/refresh', undefined,
    {
      baseURL: API_BASE,
      headers: {
        ...(oldToken ? { Authorization: `Bearer ${oldToken}` } : {}),
        ...(typeof window !== 'undefined' ? { 'x-menu-path': window.location.pathname } : {}),
      },
    },
  )
  const token = response.data?.data?.access_token
  if (response.data?.code !== 200 || typeof token !== 'string' || !token.trim()) {
    throw new Error('刷新 Token 响应无效')
  }
  // 刷新期间主动退出或重新登录时，不用旧会话响应覆盖当前状态。
  const currentToken = getAuthToken()
  if (currentToken !== oldToken) {
    if (!currentToken) throw new Error('刷新期间登录状态已清除')
    return currentToken
  }
  useAuth.getState().setToken(token.trim())
  return token.trim()
}

// 并发 401 共用刷新结果，每个原请求最多因鉴权失败重试一次。
async function recoverUnauthorized<T>(
  config: InternalAxiosRequestConfig | undefined,
  original: AxiosResponse<T> | AxiosError<T>,
): Promise<AxiosResponse<T>> {
  if (redirectingToLogin || !config || (config as AuthRetryConfig)._authRetried) {
    handleUnauthorized()
    if (axios.isAxiosError(original)) throw original
    return original
  }
  const retryConfig = config as AuthRetryConfig
  retryConfig._authRetried = true
  const sentToken = retryConfig.headers.get('Authorization')
  try {
    const currentToken = getAuthToken()
    // 另一请求已刷新成功时，直接使用新 Token 重试。
    if (!currentToken || sentToken === `Bearer ${currentToken}`) {
      refreshPromise ??= refreshAccessToken().finally(() => { refreshPromise = null })
      await refreshPromise
    }
  } catch {
    handleUnauthorized()
    if (axios.isAxiosError(original)) throw original
    return original
  }
  return client.request<T>(retryConfig)
}

// 普通请求统一通过带身份拦截器的 Axios 实例发送。
export async function request<T>(config: AxiosRequestConfig): Promise<T> {
  const response = await send<T>(config)
  return response.data
}

// 只对采用 code/msg/data 协议的普通接口检查业务码；接口选项可声明必填 msg 和原有错误兜底。
export async function requestEnvelope<T extends { code: number; msg?: string; message?: string }>(
  config: AxiosRequestConfig,
  options?: { requireMsg?: boolean; invalidMessage?: string; failureMessage?: string },
): Promise<T> {
  const response = await request<T>(config)
  if (!response || typeof response.code !== 'number' || (options?.requireMsg && typeof response.msg !== 'string')) {
    throw new Error(options?.invalidMessage || '接口响应格式无效')
  }
  if (response.code !== 200) {
    const error = new Error(response.msg || response.message || options?.failureMessage || '请求失败') as ApiRequestError
    error.code = response.code
    throw error
  }
  return response
}

// 普通读请求沿用网络重试；调用方自行管理重连节奏时只执行一次，鉴权处理不变。
async function send<T>(config: AxiosRequestConfig, retryNetworkErrors = true): Promise<AxiosResponse<T>> {
  const method = (config.method || 'GET').toUpperCase()
  const attempts = retryNetworkErrors && (method === 'GET' || method === 'HEAD') ? 3 : 1
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await client.request<T>(config)
    } catch (error) {
      if (attempt >= attempts || config.signal?.aborted || !axios.isAxiosError(error)
        || error.response || error.code === 'ERR_CANCELED') throw error
      await new Promise((resolve) => setTimeout(resolve, attempt * 250))
    }
  }
}

// 流请求共用 Axios 身份与 HTTP 状态处理；网络重试开关仅在浏览器内消费。
export async function apiFetch(input: RequestInfo | URL, init?: RequestInit & { retryNetworkErrors?: boolean }): Promise<Response> {
  const result = await send<ReadableStream<Uint8Array>>({
    baseURL: '',
    url: typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url,
    method: init?.method || 'GET',
    headers: Object.fromEntries(new Headers(init?.headers).entries()),
    data: init?.body,
    signal: init?.signal || undefined,
    withCredentials: false,
    responseType: 'stream',
    adapter: 'fetch',
    validateStatus: () => true,
  }, init?.retryNetworkErrors)
  return new Response(
    [204, 205, 304].includes(result.status) ? null : result.data,
    { status: result.status, headers: result.headers as Record<string, string> },
  )
}

// 公共任务 JSON 请求必须声明提交或查询错误模式，保留对应诊断信息和响应格式校验。
export async function requestJson<T>(
  input: RequestInfo | URL,
  init: RequestInit,
  errorPrefix: string,
  errorMode: 'task-submit' | 'task-result',
): Promise<T> {
  const response = await apiFetch(input, init)
  if (!response.ok) {
    const fallbackMessage = `${errorPrefix}: ${response.status}`
    return throwPublicTaskError(response, fallbackMessage, errorMode === 'task-submit' ? 'submit' : 'result')
  }
  try { return await response.json() as T } catch (cause) {
    throw Object.assign(new Error('任务响应格式无效'), { cause })
  }
}

export function getClientPageTraceHeaders(): Record<string, string> {
  try {
    if (typeof window === 'undefined') return {}
    const pagePath = `${window.location.pathname || ''}${window.location.search || ''}${window.location.hash || ''}`.trim()
    const referrerRaw = typeof document !== 'undefined' ? String(document.referrer || '').trim() : ''
    const referrerPath = (() => {
      if (!referrerRaw) return ''
      try {
        const u = new URL(referrerRaw)
        const currentOrigin = window.location.origin
        if (u.origin === currentOrigin) return `${u.pathname || ''}${u.search || ''}${u.hash || ''}`.trim()
        return referrerRaw
      } catch {
        return referrerRaw
      }
    })()
    return {
      ...(pagePath ? { 'x-canvas-page-path': pagePath } : {}),
      ...(referrerPath ? { 'x-canvas-referrer-path': referrerPath } : {}),
    }
  } catch {
    return {}
  }
}

export type ApiRequestError = Error & {
  status?: number
  code?: string | number
  details?: unknown
  progress?: unknown
  requestId?: string
  rawResponse?: string
}

const PUBLIC_TASK_TRACE_HEADER_KEYS = ['x-request-id', 'x-trace-id', 'cf-ray'] as const

// 提取任务服务错误中的文本，支持上游把原因放在嵌套 error 对象内。
function readTaskErrorText(value: unknown): string {
  if (typeof value === 'string') return value.trim()
  if (!value || typeof value !== 'object' || Array.isArray(value)) return ''
  const record = value as Record<string, unknown>
  return readTaskErrorText(record.message) || readTaskErrorText(record.error)
    || readTaskErrorText(record.reason) || readTaskErrorText(record.detail)
}

// 保留任务提交的网关响应摘要与追踪号，供节点错误诊断展示。
async function throwPublicTaskError(r: Response, fallbackMessage: string, mode: 'submit' | 'result'): Promise<never> {
  if (mode === 'result') {
    let body: unknown = null
    try { body = await r.json() } catch { /* 无法解析时使用状态码提示。 */ }
    const record = body && typeof body === 'object' && !Array.isArray(body) ? body as Record<string, unknown> : null
    const err: ApiRequestError = new Error(readTaskErrorText(record?.message) || readTaskErrorText(record?.error) || fallbackMessage)
    err.status = r.status
    if (record) {
      err.code = record.code as string | number | undefined
      err.details = record.details
    }
    throw err
  }

  let message = ''
  let code: unknown
  let details: unknown
  let rawResponse: string | undefined
  try {
    const text = (await r.text()).trim()
    if (text) {
      const compact = text.replace(/\s+/g, ' ').trim()
      rawResponse = compact.slice(0, 800)
      if (String(r.headers.get('content-type') || '').toLowerCase().includes('application/json')) {
        try {
          const body = JSON.parse(text) as unknown
          if (body && typeof body === 'object' && !Array.isArray(body)) {
            const record = body as Record<string, unknown>
            message = readTaskErrorText(record.message) || readTaskErrorText(record.error)
            code = record.code
            details = record.details
          } else {
            message = compact.slice(0, 240)
          }
        } catch {
          message = compact.slice(0, 240)
        }
      } else {
        message = compact.slice(0, 240)
      }
    }
  } catch { /* 无法读取正文时使用状态码提示。 */ }
  const requestId = PUBLIC_TASK_TRACE_HEADER_KEYS.map((key) => String(r.headers.get(key) || '').trim()).find(Boolean)
  const err: ApiRequestError = new Error(`${message || fallbackMessage}${requestId ? `（请求追踪号：${requestId}）` : ''}`)
  err.status = r.status
  err.code = code as string | number | undefined
  err.details = details
  err.requestId = requestId || undefined
  err.rawResponse = rawResponse
  throw err
}

// 解开 BFF 的 {code, msg, data}；HTTP 成功但业务码失败时仍抛出可识别的错误。
export async function readApiEnvelope<T>(r: Response, fallbackMessage: string): Promise<T> {
  let body: Record<string, unknown> | null = null
  try {
    const parsed: unknown = await r.json()
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) body = parsed as Record<string, unknown>
  } catch {
    // 正文解析失败时按失败处理。
  }
  if (r.ok && body && body.code === 200) return body.data as T
  const data = body?.data && typeof body.data === 'object' ? body.data as Record<string, unknown> : null
  const err: ApiRequestError = new Error(typeof body?.msg === 'string' && body.msg.trim() ? body.msg : fallbackMessage)
  err.status = r.ok && typeof body?.code === 'number' ? body.code : r.status
  err.code = typeof data?.errorCode === 'string' ? data.errorCode : undefined
  err.details = data ?? undefined
  throw err
}
