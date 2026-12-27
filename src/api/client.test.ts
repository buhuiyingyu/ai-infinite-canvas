// @vitest-environment jsdom
// 验证公共请求的业务码、错误处理，以及媒体上传和聊天请求的菜单与 Token 头。
import type { AxiosRequestConfig } from 'axios'
import { AxiosError } from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { client, requestEnvelope, requestJson } from './client'
import { getCanvasConfig, getCanvasNodeTemplates } from './canvasConfig'
import { fetchPublicTaskResult, runPublicTask } from './tasks'

const initialPath = window.location.pathname
afterEach(() => { vi.restoreAllMocks(); window.history.replaceState(null, '', initialPath) })

// 通过真实 Axios 拦截器读取菜单与身份请求头，底层 adapter 只替代网络传输。
async function readRequestHeaders(config: AxiosRequestConfig): Promise<{ menuPath: unknown; authorization: unknown }> {
  let menuPath: unknown
  let authorization: unknown
  await client.request({
    ...config,
    adapter: async (request) => {
      menuPath = request.headers.get('x-menu-path')
      authorization = request.headers.get('Authorization')
      return { data: {}, status: 200, statusText: 'OK', headers: {}, config: request }
    },
  })
  return { menuPath, authorization }
}

describe('请求菜单鉴权路径', () => {
  it.each(['/imagestudio/imgapi/v1/image/async_upload', '/imagestudio/imgapi/v1/image/upload_result'])('媒体接口 %s 使用当前页面菜单且覆盖旧值', async url => {
    window.history.replaceState(null, '', '/design/projects')
    expect((await readRequestHeaders({ baseURL: '', url, headers: { 'x-menu-path': '/stale-menu' } })).menuPath).toBe('/design/projects')
  })

  it.each([
    '/imagestudio/imgapi/v1/canvas/config',
    '/imagestudio/imgapi/v1/image/async_upload/other',
    '/imagestudio/imgapi/v1/image/upload_result/other',
  ])('相邻接口 %s 仍使用页面菜单', async url => {
    window.history.replaceState(null, '', '/design/projects')
    expect((await readRequestHeaders({ baseURL: '', url })).menuPath).toBe('/design/projects')
  })

  it('muse_canvas 和普通请求均使用页面路径，不包含查询和锚点', async () => {
    window.history.replaceState(null, '', '/design/projects?source=test#panel')
    expect((await readRequestHeaders({ url: '/agent-api/v1/agent/session', headers: { 'X-Agent-Name': 'muse_canvas' } })).menuPath)
      .toBe('/design/projects')
    expect((await readRequestHeaders({ url: '/api/v1/func/users/me' })).menuPath).toBe('/design/projects')
  })

  it('六个 Muse 接口均随当前页面更新菜单路径', async () => {
    const requests = [
      ['POST', '/agent-api/v1/agent/canvas/memory/context'],
      ['POST', '/agent-api/v1/agent/canvas/public/agents/chat'],
      ['GET', '/agent-api/v1/agent/canvas/public/agents/chat/events?sessionId=session-1&runId=run-1'],
      ['POST', '/agent-api/v1/agent/canvas/public/agents/chat/resume'],
      ['POST', '/agent-api/v1/agent/canvas/public/agents/chat/abort'],
      ['GET', '/agent-api/v1/agent/session'],
    ]
    for (const pathname of ['/design/projects', '/design/studio']) {
      window.history.replaceState(null, '', pathname)
      for (const [method, url] of requests) {
        const headers = await readRequestHeaders({ method, url, headers: { 'X-Agent-Name': 'muse_canvas' } })
        expect(headers.menuPath).toBe(pathname)
      }
    }
  })

  it('muse_canvas 聊天每次请求都读取项目当前 Token', async () => {
    window.history.replaceState(null, '', '/design/projects')
    const previous = localStorage.getItem('access_token')
    try {
      localStorage.setItem('access_token', 'first-token')
      const first = await readRequestHeaders({
        url: '/agent-api/v1/agent/canvas/public/agents/chat', method: 'POST', headers: { 'X-Agent-Name': 'muse_canvas' },
      })
      expect(first.authorization).toBe('Bearer first-token')
      expect(first.menuPath).toBe('/design/projects')

      localStorage.setItem('access_token', 'refreshed-token')
      const second = await readRequestHeaders({
        url: '/agent-api/v1/agent/canvas/public/agents/chat', method: 'POST', headers: { 'X-Agent-Name': 'muse_canvas' },
      })
      expect(second.authorization).toBe('Bearer refreshed-token')
    } finally {
      if (previous === null) localStorage.removeItem('access_token')
      else localStorage.setItem('access_token', previous)
    }
  })
})

describe('三字段请求', () => {
  it('HTTP 失败沿用 Axios 错误对象并保留服务端消息、业务码和详情', async () => {
    await expect(client.request({ url: '/example', adapter: async config => {
      throw new AxiosError('Request failed with status code 403', 'ERR_BAD_REQUEST', config, undefined, {
        data: { msg: '无权访问', code: 403, details: { reason: 'denied' } }, status: 403, statusText: 'Forbidden', headers: {}, config,
      })
    } })).rejects.toMatchObject({ message: '无权访问', status: 403, code: 403, details: { reason: 'denied' } })
  })

  it.each([
    ['ERR_NETWORK', 'Network Error', '网络请求失败，请检查网络后重试'],
    ['ECONNABORTED', 'timeout of 1000ms exceeded', '请求超时，请重试'],
    ['ERR_CANCELED', 'canceled', '请求已取消'],
  ])('%s 使用中文默认提示且保留错误码和原始异常', async (code, original, message) => {
    await expect(client.request({ url: '/example', adapter: async config => {
      throw new AxiosError(original, code, config)
    } })).rejects.toMatchObject({ message, code, cause: expect.objectContaining({ message: original }) })
  })

  it('无业务正文的 HTTP 失败也使用中文提示', async () => {
    await expect(client.request({ url: '/example', adapter: async config => {
      throw new AxiosError('Request failed with status code 502', 'ERR_BAD_RESPONSE', config, undefined, {
        data: '', status: 502, statusText: 'Bad Gateway', headers: {}, config,
      })
    } })).rejects.toMatchObject({ message: '请求失败（HTTP 502）', status: 502, code: 'ERR_BAD_RESPONSE' })
  })

  it('保留成功响应，并统一抛出业务失败及无效协议错误', async () => {
    const transport = vi.spyOn(client, 'request')
    const success = { code: 200, msg: '请求成功', data: { id: 'example' } }
    transport.mockResolvedValueOnce({ data: success })
    expect(await requestEnvelope<typeof success>({ url: '/example' })).toBe(success)

    transport.mockResolvedValueOnce({ data: { code: 403, msg: '无权访问', data: null } })
    await expect(requestEnvelope({ url: '/example' })).rejects.toMatchObject({ message: '无权访问', code: 403 })

    transport.mockResolvedValueOnce({ data: { data: {} } })
    await expect(requestEnvelope({ url: '/example' })).rejects.toThrow('接口响应格式无效')
  })

  it('按接口声明校验必填 msg，并保留原有错误兜底文案', async () => {
    const transport = vi.spyOn(client, 'request')
    transport.mockResolvedValueOnce({ data: { code: 200, msg: 123, data: {} } })
    await expect(requestEnvelope({ url: '/menu' }, { requireMsg: true })).rejects.toThrow('接口响应格式无效')

    transport.mockResolvedValueOnce({ data: { code: 500, msg: '', data: null } })
    await expect(requestEnvelope({ url: '/menu' }, { requireMsg: true, failureMessage: '菜单加载失败' }))
      .rejects.toMatchObject({ message: '菜单加载失败', code: 500 })
  })
})

describe('公共任务 JSON HTTP 错误', () => {
  it.each(['submit', 'result'] as const)('任务 %s 无有效错误正文时使用中文兜底', async mode => {
    vi.spyOn(client, 'request').mockResolvedValueOnce({ status: 502, headers: {}, data: new Response('').body })
    const task = mode === 'submit' ? runPublicTask({ request: { kind: 'chat', prompt: '' } }) : fetchPublicTaskResult({ taskId: 'task' })
    await expect(task).rejects.toMatchObject({ status: 502, message: mode === 'submit' ? '提交任务失败: 502' : '查询任务结果失败: 502' })
  })

  it('任务成功状态下的损坏 JSON 提示中文并保留解析异常', async () => {
    vi.spyOn(client, 'request').mockResolvedValueOnce({ status: 200, headers: {}, data: new Response('{').body })
    await expect(fetchPublicTaskResult({ taskId: 'task' })).rejects.toMatchObject({ message: '任务响应格式无效', cause: expect.any(SyntaxError) })
  })

  it('任务查询固定走公共端点并保留嵌套错误和详情', async () => {
    const transport = vi.spyOn(client, 'request').mockResolvedValueOnce({
      status: 502, headers: { 'content-type': 'application/json' },
      data: new Response(JSON.stringify({ error: { message: '结果暂不可用' }, code: 'RESULT_FAILED', details: { taskId: 'task-1' } })).body,
    })
    await expect(fetchPublicTaskResult({ taskId: 'task-1' })).rejects.toMatchObject({
      message: '结果暂不可用', status: 502, code: 'RESULT_FAILED', details: { taskId: 'task-1' },
    })
    expect(transport).toHaveBeenCalledTimes(1)
    expect(transport).toHaveBeenCalledWith(expect.objectContaining({
      url: '/api/public/tasks/result', method: 'POST', data: JSON.stringify({ taskId: 'task-1' }),
    }))
  })

  it('任务提交遇到 504 直接返回错误，只发送一次原任务请求', async () => {
    const transport = vi.spyOn(client, 'request').mockResolvedValueOnce({
      status: 504, headers: { 'content-type': 'application/json' },
      data: new Response(JSON.stringify({ message: '任务网关超时' })).body,
    })
    await expect(runPublicTask({ request: { kind: 'text_to_image', prompt: '绘制花朵' } }))
      .rejects.toMatchObject({ status: 504, message: '任务网关超时' })
    expect(transport).toHaveBeenCalledTimes(1)
    expect(transport).toHaveBeenCalledWith(expect.objectContaining({ url: '/api/public/tasks', method: 'POST' }))
  })

  it.each([
    ['image_to_prompt', 504],
    ['image_edit', 500],
  ] as const)('%s 任务遇到 %s 保留原错误，不切换其他端点', async (kind, status) => {
    const transport = vi.spyOn(client, 'request').mockResolvedValueOnce({
      status, headers: { 'content-type': 'application/json' },
      data: new Response(JSON.stringify({ message: '任务处理失败' })).body,
    })
    await expect(runPublicTask({ request: { kind, prompt: '示例' } }))
      .rejects.toMatchObject({ status, message: '任务处理失败' })
    expect(transport).toHaveBeenCalledTimes(1)
    expect(transport).toHaveBeenCalledWith(expect.objectContaining({ url: '/api/public/tasks', method: 'POST' }))
  })

  it('任务提交保留上游错误、追踪号和原始响应摘要', async () => {
    const body = JSON.stringify({ code: 'upstream_failed', message: { error: '供应商失败' }, details: { retryable: false } })
    vi.spyOn(client, 'request').mockResolvedValueOnce({
      status: 502,
      headers: { 'content-type': 'application/json', 'x-request-id': 'trace-demo' },
      data: new Response(body).body,
    })
    await expect(requestJson('/api/public/tasks', { method: 'POST' }, '提交任务失败', 'task-submit'))
      .rejects.toMatchObject({
        message: '供应商失败（请求追踪号：trace-demo）', status: 502,
        code: 'upstream_failed', details: { retryable: false }, requestId: 'trace-demo', rawResponse: body,
      })
  })

})

// 通过真实请求拦截器捕获最终请求头，仅以本地 adapter 替代网络传输。
async function readMenuPath(config: AxiosRequestConfig): Promise<unknown> {
  let menuPath: unknown
  await client.request({
    ...config,
    adapter: async (request) => {
      menuPath = request.headers.get('x-menu-path')
      return { data: {}, status: 200, statusText: 'OK', headers: {}, config: request }
    },
  })
  return menuPath
}

describe('请求菜单鉴权路径', () => {
  it.each([
    ['/design/projects', '/agent-api/v1/agent/session'],
    ['/design/studio', '/agent-api/v1/agent/session'],
    ['/design/projects', 'https://client-gw.mesocial.cn/agent-api/v1/agent/canvas/public/agents/chat'],
    ['/design/studio', 'https://client-gw.mesocial.cn/agent-api/v1/agent/canvas/memory/context'],
  ])('Muse 从 %s 请求 %s 时使用当前页面菜单', async (pathname, url) => {
    window.history.replaceState(null, '', pathname)
    const menuPath = await readMenuPath({
      url,
      headers: { 'X-Agent-Name': 'muse_canvas', 'x-menu-path': '/stale-menu' },
    })
    expect(menuPath).toBe(pathname)
  })

  it('普通身份请求仍使用当前浏览器路径', async () => {
    window.history.replaceState(null, '', '/design/projects')
    expect(await readMenuPath({ url: '/api/v1/func/users/me' })).toBe('/design/projects')
  })

  it('其他智能体不继承 Muse Canvas 的业务菜单', async () => {
    window.history.replaceState(null, '', '/design/studio')
    expect(await readMenuPath({
      url: '/agent-api/v1/agent/session', headers: { 'x-agent-name': 'muse' },
    })).toBe('/design/studio')
  })
})

// 通过实际请求入口检查配置路径不会叠加普通 API_BASE。
it('画布配置和模板使用完整同源路径并返回原始信封', async () => {
  const envelope = { code: 200, message: '成功', data: {} }
  const transport = vi.spyOn(client, 'request').mockResolvedValue({ data: envelope })
  expect(await getCanvasConfig()).toBe(envelope)
  expect(await getCanvasNodeTemplates()).toBe(envelope)
  expect(transport.mock.calls.map(([config]) => [config.baseURL, config.url])).toEqual([
    ['', '/imagestudio/imgapi/v1/canvas/config'],
    ['', '/imagestudio/imgapi/v1/canvas/config/node-templates'],
  ])
})
