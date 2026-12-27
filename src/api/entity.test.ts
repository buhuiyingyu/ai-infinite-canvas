// 验证主体接口只提交请求并原样返回成功响应，业务字段由调用方处理。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { requestEnvelope } from '@/api/client'
import { createEntity, deleteEntity, getEntityDetail, getEntityPage, updateEntity } from './entity'

vi.mock('@/api/client', () => ({ requestEnvelope: vi.fn() }))

const mockedRequest = vi.mocked(requestEnvelope)

describe('Entity 接口', () => {
  beforeEach(() => { mockedRequest.mockReset() })

  it('详情与软删编码路径 ID，保留取消信号和最终收藏态', async () => {
    const entityId = 'entity/example ?'
    const signal = new AbortController().signal
    const detail = { code: 200, message: '请求成功', data: { entity_id: entityId } }
    mockedRequest.mockResolvedValueOnce(detail)
    expect(await getEntityDetail(entityId, signal)).toBe(detail)
    expect(mockedRequest).toHaveBeenLastCalledWith({
      baseURL: '', url: '/asset/v1/entity/entity%2Fexample%20%3F', method: 'GET', signal,
    })
    const deleted = { code: 200, message: '请求成功', data: { entity_id: entityId, collected: false } }
    mockedRequest.mockResolvedValueOnce(deleted)
    expect(await deleteEntity(entityId)).toBe(deleted)
    expect(mockedRequest).toHaveBeenLastCalledWith({
      baseURL: '', url: '/asset/v1/entity/entity%2Fexample%20%3F', method: 'DELETE',
    })
  })

  it('创建不补来源会话，更新原样发送局部字段', async () => {
    const view = { asset_id: 'asset-1', url: 'gs://example/image.png', width: 640, height: 360 }
    const input = { entity_type: 'prop' as const, name: '道具', main_view: view, multi_views: [view], source: 'upload' as const }
    const created = { code: 200, message: '请求成功', data: { entity_id: 'entity-1', created_at: '2026-11-12T00:00:00Z', updated_at: '2026-11-12T00:00:00Z' } }
    mockedRequest.mockResolvedValueOnce(created)
    expect(await createEntity(input)).toBe(created)
    expect(mockedRequest).toHaveBeenLastCalledWith({
      baseURL: '', url: '/asset/v1/entity/create', method: 'POST', data: input,
    })
    const changes = { entity_id: 'entity-1', description: null }
    const updated = { code: 200, message: '请求成功', data: null }
    mockedRequest.mockResolvedValueOnce(updated)
    expect(await updateEntity(changes)).toBe(updated)
    expect(mockedRequest).toHaveBeenLastCalledWith({
      baseURL: '', url: '/asset/v1/entity/update', method: 'PUT', data: changes,
    })
  })

  it('列表只提交新协议参数并原样返回 code、message、data', async () => {
    const input = { scope: 'personal' as const, entity_type: 'character' as const, query: '主体', cursor: 'next-page', size: 20 }
    const response = { code: 200, message: '请求成功', data: { items: [], next_cursor: null, has_more: false, total: 0 } }
    const signal = new AbortController().signal
    mockedRequest.mockResolvedValueOnce(response)
    expect(await getEntityPage(input, signal)).toBe(response)
    expect(mockedRequest).toHaveBeenCalledTimes(1)
    expect(mockedRequest).toHaveBeenCalledWith({
      baseURL: '', url: '/asset/v1/entity/canvas/page', method: 'POST', data: input, signal,
    })
  })

  it('省略来源查询全部或显式筛选来源，不补写可选参数', async () => {
    const response = { code: 200, message: '请求成功', data: { items: [], next_cursor: null, has_more: false, total: 0 } }
    mockedRequest.mockResolvedValue(response)
    await getEntityPage({ size: 20 })
    expect(mockedRequest).toHaveBeenCalledTimes(1)
    expect(mockedRequest).toHaveBeenLastCalledWith({
      baseURL: '', url: '/asset/v1/entity/canvas/page', method: 'POST', data: { size: 20 }, signal: undefined,
    })
    await getEntityPage({ scope: 'personal', size: 20 })
    expect(mockedRequest).toHaveBeenLastCalledWith({
      baseURL: '', url: '/asset/v1/entity/canvas/page', method: 'POST', data: { scope: 'personal', size: 20 }, signal: undefined,
    })
    await getEntityPage({ scope: 'system' })
    expect(mockedRequest).toHaveBeenLastCalledWith(expect.objectContaining({ data: { scope: 'system' } }))
    const input = { scope: 'system' as const, entity_type: null, query: null, cursor: null, size: 20 }
    await getEntityPage(input)
    expect(mockedRequest).toHaveBeenLastCalledWith(expect.objectContaining({ data: input }))
  })


})
