// 验证历史投影与真实 Job 提取，清单未知尝试不创建任务。
import { expect, it } from 'vitest'
import samples from './fixtures/muse-chat-20261217.json'
import type { MuseHistoryPage, MuseGenerationChecklist } from '@/api/museChatProtocol'
import { mapMuseCanvasHistoryItem, readMusePartJobs } from './museCanvasAdapter'
it.each(samples)('场景 $scenario 历史按原位置展示并保留公开数据', sample => {
  for (const item of (sample.history.data as MuseHistoryPage).items) {
    const message = mapMuseCanvasHistoryItem(item)
    expect(message.runId).toBe(item.runId)
    if (item.role === 'assistant') {
      expect(message.parts).toEqual(item.parts)
      expect(message.content).toBe(item.parts.flatMap(part => part.type === 'output_text' ? [part.text] : []).join(''))
    }
  }
})
it('受理未知不生成 Job，清单与媒体的同一 Job 去重并保留正式节点要求', () => {
  const page = samples[5].history.data as MuseHistoryPage
  const parts = page.items.flatMap(item => item.role === 'assistant' ? item.parts : [])
  expect(readMusePartJobs(parts)).toHaveLength(2)
  expect(readMusePartJobs(parts).every(job => job.requireExistingNode)).toBe(true)
  const card = parts.find(part => part.type === 'card.generation_checklist') as MuseGenerationChecklist
  expect(readMusePartJobs([{ ...card, outputs: [{ task_item_id: 'item-front', item_id: 'o', attempt_id: 'a', node_id: card.items[0].node_id!, status: 'unknown' }] }])).toEqual([])
})
