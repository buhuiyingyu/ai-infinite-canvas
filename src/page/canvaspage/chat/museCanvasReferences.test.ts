// @vitest-environment jsdom
// 验证会话引用只接受已在画布的节点或服务端画布节点，不再按 URL 拼造素材。
import { beforeEach, expect, it } from 'vitest'
import type { Node } from '@xyflow/react'
import { useRFStore } from '@/stores/canvasStore'
import { planChatReferenceNodes } from './chatReferencePreparation'

beforeEach(() => { useRFStore.setState({ nodes: [], edges: [] }) })

it('只持有 URL 的上传附件不能被拼成画布素材节点', () => {
  expect(() => planChatReferenceNodes([{ key: 'upload-a', kind: 'image', label: 'a.png', url: 'https://example.test/a.png' }], [])).toThrow('缺少画布节点')
  expect(useRFStore.getState().nodes).toEqual([])
})

it('已有画布节点复用身份，不复制媒体结果', () => {
  const node: Node = { id: 'image-a', type: 'taskNode', position: { x: 0, y: 0 }, data: { kind: 'image', imageUrl: 'https://example.test/a.png' } }
  useRFStore.setState({ nodes: [node] })
  const plan = planChatReferenceNodes([{ key: 'canvas-a', nodeId: node.id, kind: 'image', label: 'a.png', url: 'https://example.test/a.png' }], [])
  expect(plan.refs).toEqual([{ id: node.id, name: 'a.png', kind: 'image' }])
  expect(plan.nodes).toEqual([])
})
