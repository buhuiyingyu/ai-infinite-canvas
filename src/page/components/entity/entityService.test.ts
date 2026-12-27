// 验证主体软删响应、无会话图片 AI 参数和上传数据处理。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createEntityReferences as requestReferences, deleteEntity as requestDelete, reasonEntityImage as requestReason } from '@/api/entity'
import { createEntityReferences, deleteEntity, reasonEntityImage, toEntityAssetRef } from './entityService'

vi.mock('@/api/entity', () => ({
  createEntityReferences: vi.fn(), deleteEntity: vi.fn(), reasonEntityImage: vi.fn(),
}))

const deleteRequest = vi.mocked(requestDelete)
const reasonRequest = vi.mocked(requestReason)
const referencesRequest = vi.mocked(requestReferences)

describe('Entity 响应处理', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })
  afterEach(() => { vi.restoreAllMocks() })

  it('读取软删后的最终态，拒绝空响应、错误主体或仍在库中的结果', async () => {
    const state = { entity_id: 'entity-1', collected: false }
    deleteRequest.mockResolvedValueOnce({ code: 200, message: '请求成功', data: state })
    expect(await deleteEntity('entity-1')).toBe(state)
    deleteRequest.mockResolvedValueOnce({ code: 200, message: '请求成功', data: null })
    await expect(deleteEntity('entity-1')).rejects.toThrow('主体删除响应无效')
    deleteRequest.mockResolvedValueOnce({ code: 200, message: '请求成功', data: { ...state, entity_id: 'other' } })
    await expect(deleteEntity('entity-1')).rejects.toThrow('主体删除响应无效')
    deleteRequest.mockResolvedValueOnce({ code: 200, message: '请求成功', data: { ...state, collected: true } })
    await expect(deleteEntity('entity-1')).rejects.toThrow('主体仍在库中')
  })

  it('沿用反推和生成接口，不传会话并使用秒级操作时间', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(1794441600123)
    const main = { asset_id: 'main', url: 'gs://example/main.png', http_url: 'https://example.invalid/main.png', width: 640, height: 360 }
    const reference = { ...main, asset_id: 'ref', url: 'gs://example/ref.png' }
    const result = { url: main.url, prompt: 'prompt', description: '描述', logic_type: 'prop' as const }
    reasonRequest.mockResolvedValueOnce({ code: 200, data: result })
    expect(await reasonEntityImage(main)).toBe(result)
    expect(reasonRequest).toHaveBeenCalledWith({
      main_view: { url: main.url, http_url: main.http_url }, meta: { client_ts: 1794441600 },
    })
    referencesRequest.mockResolvedValueOnce({ code: 200, data: { multi_view: reference } })
    expect(await createEntityReferences(main, 'prop', [reference])).toBe(reference)
    expect(referencesRequest).toHaveBeenCalledWith({
      main_view: { url: main.url, http_url: main.http_url, logic_type: 'prop' },
      reference_view: [{ url: reference.url, http_url: reference.http_url }], meta: { client_ts: 1794441600 },
    })
  })

  it('只将统一上传成功结果转换为主体资源，不解析旧上传协议', () => {
    const result = toEntityAssetRef({ id: 'local', assetId: 'asset-1', kind: 'image', fileName: 'example.png', fileType: 'png',
      sizeBytes: 3, contentType: 'image/png', url: 'https://example.invalid/image.png', storageUrl: 'gs://example/image.png',
      thumbnailUrl: null, width: 640, height: 360 })
    expect(result).toEqual({ asset_id: 'asset-1', url: 'gs://example/image.png', http_url: 'https://example.invalid/image.png',
      width: 640, height: 360, thumbnail_url: null, thumbnail_http_url: null })
  })

})
