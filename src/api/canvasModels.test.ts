// 验证三份画布配置请求均使用同源真实接口路径，并保留完整响应。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { request } from './client'
import { getCanvasModels } from './canvasModels'
import { getCanvasConfig, getCanvasNodeTemplates } from './canvasConfig'

vi.mock('./client', () => ({ request: vi.fn() }))
beforeEach(() => { vi.clearAllMocks() })

describe('画布模型目录接口', () => {
  it('请求完整目录，不传 node_type 或 capability', async () => {
    const response = { code: 200, message: '请求成功', data: { version: 'v1', generated_at: '2026-11-02', models: [] } }
    vi.mocked(request).mockResolvedValue(response)
    expect(await getCanvasModels()).toBe(response)
    expect(request).toHaveBeenCalledTimes(1)
    expect(request).toHaveBeenCalledWith({
      baseURL: '', url: '/imagestudio/imgapi/v1/canvas/config/models', method: 'GET', signal: undefined,
    })
  })

  it('请求配置与空白模板，保留原始业务码且不加入 Mock 专用路径', async () => {
    const response = { code: 500, message: '原样返回', data: {} }
    vi.mocked(request).mockResolvedValue(response)
    expect(await getCanvasConfig()).toBe(response)
    expect(await getCanvasNodeTemplates()).toBe(response)
    expect(request).toHaveBeenNthCalledWith(1, { baseURL: '', url: '/imagestudio/imgapi/v1/canvas/config', method: 'GET' })
    expect(request).toHaveBeenNthCalledWith(2, { baseURL: '', url: '/imagestudio/imgapi/v1/canvas/config/node-templates', method: 'GET' })
  })
})
