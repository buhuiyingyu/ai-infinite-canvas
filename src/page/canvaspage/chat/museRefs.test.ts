// 验证 muse_canvas 输入框引用在编辑、发送和历史展示时保持正确的对象与范围。
import { describe, expect, it } from 'vitest'
import { buildMuseRefs, rebaseChatMentions, splitTextByMuseRefs } from './museRefs'

describe('museRefs', () => {
  it('给同名对象保留各自 id，并用草稿改动重算后续范围', () => {
    const previous = '@小王 和 @小王 一起出场'
    const mentions = [
      { type: 'entity' as const, id: 'entity-first', name: '小王', start: 0, end: 3 },
      { type: 'entity' as const, id: 'entity-second', name: '小王', start: 6, end: 9 },
    ]
    const prompt = `请绘制：${previous}`
    const refs = buildMuseRefs({ prompt, offset: 4, mentions, nodes: mentions.map(({ type, id, name }) => ({ type, id, name })) })

    expect(refs).toEqual([
      { type: 'entity', id: 'entity-first', name: '小王', range: [[4, 7]] },
      { type: 'entity', id: 'entity-second', name: '小王', range: [[10, 13]] },
    ])

    expect(rebaseChatMentions(previous, `开场 ${previous}`, mentions)).toEqual([
      { ...mentions[0], start: 3, end: 6 },
      { ...mentions[1], start: 9, end: 12 },
    ])
  })

  it('删除或覆盖引用时移除它，附图资产仍以无 range 的引用发送', () => {
    const nextMentions = rebaseChatMentions('@角色A 与场景', '@角色 与场景', [
      { type: 'entity', id: 'entity-a', name: '角色A', start: 0, end: 4 },
    ])
    expect(nextMentions).toEqual([])

    const refs = buildMuseRefs({
      prompt: '请使用附图',
      offset: 0,
      mentions: nextMentions,
      nodes: [{ type: 'image', id: 'node-image', name: '参考图' }],
    })
    expect(refs).toEqual([{ type: 'image', id: 'node-image', name: '参考图' }])
    expect(splitTextByMuseRefs('请使用附图', refs)).toEqual([{ text: '请使用附图' }])
  })
})

 it('所有节点类型只传节点 id，文本附件不携带 @ 范围', () => {
   const types = ['entity', 'image', 'video', 'audio', 'text'] as const
   const refs = buildMuseRefs({ prompt: '🎨 @文案', offset: 0, mentions: [{ type: 'text', id: 'node-text', name: '文案', start: 3, end: 6 }], nodes: types.map((type) => ({ type, id: `node-${type}`, name: type === 'text' ? '文案' : type })) })
   expect(refs[4]).toEqual({ type: 'text', id: 'node-text', name: '文案' })
   expect(refs).toHaveLength(5)
   for (const ref of refs) { expect(ref).not.toHaveProperty('kind'); expect(ref).not.toHaveProperty('url') }
   expect(splitTextByMuseRefs('🎨 @文案', refs)).toEqual([{ text: '🎨 @文案' }])
   expect(splitTextByMuseRefs('🎨 @文案', [{ type: 'text', id: 'bad', name: '文案', range: [[-1, 6]] }])).toEqual([{ text: '🎨 @文案' }])
 })

it('同一素材多次引用只占一条，未引用素材仍保留且没有 range', () => {
  const prompt = '@图 和 @图'
  const refs = buildMuseRefs({ prompt, offset: 0,
    mentions: [
      { type: 'image', id: 'image-a', name: '图', start: 0, end: 2 },
      { type: 'image', id: 'image-a', name: '图', start: 5, end: 7 },
    ],
    nodes: [
      { type: 'image', id: 'image-b', name: '另一张' },
      { type: 'image', id: 'image-a', name: '图' },
    ],
  })
  expect(refs).toEqual([
    { type: 'image', id: 'image-b', name: '另一张' },
    { type: 'image', id: 'image-a', name: '图', range: [[0, 2], [5, 7]] },
  ])
  expect(splitTextByMuseRefs(prompt, refs)).toEqual([
    { text: '@图', ref: refs[1] }, { text: ' 和 ' }, { text: '@图', ref: refs[1] },
  ])
})
