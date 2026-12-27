// 验证画布保存适配器在 HTTP 非安全上下文中仍能生成标准 UUID。
import { webcrypto } from 'node:crypto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { buildGraphForFlowSave } from '@/lib/flows/flowGraphAdapter'

describe('画布保存图标识', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('crypto.randomUUID 可用时保留原生返回值', () => {
    const nativeUuid = '123e4567-e89b-42d3-a456-426614174000'
    vi.stubGlobal('crypto', {
      randomUUID: () => nativeUuid,
      getRandomValues: () => {
        throw new Error('不应调用 getRandomValues')
      },
    })

    const graph = buildGraphForFlowSave({
      projectId: 'test',
      name: '原生 UUID 图',
      nodes: [],
      edges: [],
    })

    expect(graph.graphId).toBe(nativeUuid)
  })

  it('crypto.randomUUID 不可用时使用 getRandomValues 生成 UUIDv4', () => {
    vi.stubGlobal('crypto', {
      getRandomValues: webcrypto.getRandomValues.bind(webcrypto),
    })

    const graph = buildGraphForFlowSave({
      projectId: 'test',
      name: '新图',
      nodes: [],
      edges: [],
    })

    expect(graph.graphId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  })
})
