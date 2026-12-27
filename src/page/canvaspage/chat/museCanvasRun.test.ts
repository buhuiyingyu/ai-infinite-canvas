// @vitest-environment jsdom
// 用 MD 八组真实路由回放验证实时、重连、历史一致性及原消息归属。
import { beforeEach, expect, it, vi } from 'vitest'
import samples from './fixtures/muse-chat-20261217.json'
import { createSseEventParser } from '@/api/sse'
import { parseChatStreamEvent } from '@/api/chatStreamProtocol'
import { agentsChatRunEventsStream } from '@/api/chat'
import type { MuseHistoryPage, MuseStreamEvent } from '@/api/museChatProtocol'
import { useLiveChatRunStore } from '@/stores/liveChatRunStore'
import { runMuseCanvasTurn, type MuseCanvasStreamOpener } from './museCanvasRun'
import { mapMuseCanvasHistoryItem } from './museCanvasAdapter'
import type { ChatMessage } from '@/stores/chatRuntimeStore'
vi.mock('@/api/chat', () => ({ agentsChatRunEventsStream: vi.fn(), abortAgentsChatRun: vi.fn() }))
beforeEach(() => { localStorage.clear(); useLiveChatRunStore.getState().clearRun(); vi.clearAllMocks() })
// 只解析文档原始 SSE，不把快照预转换成旧协议。
function events(source: string): MuseStreamEvent[] {
  const parser = createSseEventParser()
  return [...parser.push(source), ...parser.finish()].flatMap(frame => {
    const event = parseChatStreamEvent(frame.event, JSON.parse(frame.data))
    return event ? [event] : []
  })
}
// 生产流控制器使用同步消息容器，便于逐帧检查中间状态。
function harness(seed: ChatMessage[] = []) {
  let messages = seed
  const running = vi.fn(), onJob = vi.fn(), reloadHistory = vi.fn()
  const deps = { setMessages: (update: (value: ChatMessage[]) => ChatMessage[]) => { messages = update(messages) },
    setRunning: running, registerControl: vi.fn(), onJob, reloadHistory }
  return { deps, get messages() { return messages }, running, onJob }
}
it.each(samples)('场景 $scenario 的实时输出与服务端历史公开片段一致', async sample => {
  const page = sample.history.data as MuseHistoryPage
  const seed = page.items.filter(item => item.role === 'user').map(mapMuseCanvasHistoryItem)
  if (sample.scenario === 6 || sample.scenario === 7) seed.push(...(samples[4].history.data as MuseHistoryPage).items.filter(item => item.role === 'assistant').map(mapMuseCanvasHistoryItem))
  const h = harness(seed)
  await runMuseCanvasTurn(h.deps, { tabId: 's', sessionKey: 's', runId: '', userMessageId: '', assistantMessageId: '',
    open: async handlers => { events(sample.live).forEach(handlers.onEvent); return vi.fn() } })
  for (const item of page.items.filter(item => item.role === 'assistant')) {
    expect(h.messages.find(message => message.id === item.id)?.parts).toEqual(item.parts)
  }
  expect(h.running).toHaveBeenLastCalledWith('s', false)
})
it.each(samples)('场景 $scenario 重连快照与历史一致且重复回放不重复片段', async sample => {
  const page = sample.history.data as MuseHistoryPage
  const h = harness(page.items.map(mapMuseCanvasHistoryItem))
  const runId = events(sample.reconnect).find(event => event.event === 'initial')!
  if (runId.event !== 'initial') throw new Error('缺少轮次')
  const replay = () => runMuseCanvasTurn(h.deps, { tabId: 's', sessionKey: 's', runId: runId.data.run_id,
    userMessageId: runId.data.run_id, assistantMessageId: '', resuming: true,
    open: async handlers => { events(sample.reconnect).forEach(handlers.onEvent); return vi.fn() } })
  await replay(); const previous = structuredClone(h.messages); await replay()
  expect(h.messages).toEqual(previous)
  for (const item of page.items.filter(item => item.role === 'assistant')) expect(h.messages.find(message => message.id === item.id)?.parts).toEqual(item.parts)
})
it('断线快照全文替换后继续追加正文，done 不结算仍在运行的媒体', async () => {
  const h = harness()
  let handlers!: Parameters<MuseCanvasStreamOpener>[0]
  vi.mocked(agentsChatRunEventsStream).mockImplementation(async (_request, next) => {
    next.onEvent({ event: 'message.snapshot', data: { message_id: 'm', index: 1, status: 'in_progress',
      parts: [{ type: 'output_text', message_id: 'm', part_index: 1, status: 'running', text: '已经收到' }] } })
    next.onEvent({ event: 'output_text.delta', data: { message_id: 'm', part_index: 1, delta: '后半段' } })
    next.onEvent({ event: 'media.submitted', data: { message_id: 'm', part_index: 2, job_id: 'j', kind: 'image' } })
    next.onEvent({ event: 'done', data: { reason: 'finished', notice: '任务仍在处理' } })
    return vi.fn()
  })
  const complete = runMuseCanvasTurn(h.deps, { tabId: 's', sessionKey: 's', runId: 'r', userMessageId: 'r', assistantMessageId: '',
    open: async next => { handlers = next; return vi.fn() } })
  handlers.onEvent({ event: 'message.created', data: { message_id: 'm', index: 1 } })
  handlers.onEvent({ event: 'output_text.delta', data: { message_id: 'm', part_index: 1, delta: '已经' } })
  handlers.onError?.(new Error('断线')); await complete
  expect(h.messages[0].content).toBe('已经收到后半段')
  expect(h.messages[0].parts?.[1]).toMatchObject({ type: 'media', status: 'submitted' })
})
it('新轮连接更新原卡并忽略已关闭连接的迟到事件', async () => {
  const h = harness([{ id: 'old', runId: 'old-run', role: 'assistant', content: '', ts: '', parts: [
    { type: 'card.todo_list', message_id: 'old', part_index: 1, plan_id: 'plan', items: [], status: 'awaiting', action_id: 'a' },
  ] }])
  let handlers!: Parameters<MuseCanvasStreamOpener>[0]
  const done = runMuseCanvasTurn(h.deps, { tabId: 's', sessionKey: 's', runId: 'new-run', userMessageId: 'new-run', assistantMessageId: '',
    open: async next => { handlers = next; return vi.fn() } })
  handlers.onEvent({ event: 'card.todo_list', data: { message_id: 'old', part_index: 1, plan_id: 'plan', items: [], status: 'confirmed', action_id: 'a' } })
  handlers.onEvent({ event: 'done', data: { reason: 'finished' } }); await done
  handlers.onEvent({ event: 'card.todo_list', data: { message_id: 'old', part_index: 1, plan_id: 'plan', items: [], status: 'awaiting', action_id: 'a' } })
  expect(h.messages[0]).toMatchObject({ runId: 'old-run', parts: [{ status: 'confirmed' }] })
})

it('来源消息晚于媒体到达时，补齐消息后仍即时通知 Job 入口', async () => {
  const h = harness(), onParts = vi.fn()
  await runMuseCanvasTurn({ ...h.deps, onParts }, { tabId: 's', sessionKey: 's', runId: 'r', userMessageId: 'r', assistantMessageId: '',
    open: async handlers => {
      handlers.onEvent({ event: 'media.submitted', data: { message_id: 'late', part_index: 1, job_id: 'job-late', kind: 'image' } })
      expect(h.onJob).not.toHaveBeenCalled()
      handlers.onEvent({ event: 'message.created', data: { message_id: 'late', index: 1 } })
      expect(onParts).toHaveBeenCalledWith([expect.objectContaining({ type: 'media', job_id: 'job-late' })], expect.anything())
      expect(h.onJob).toHaveBeenCalledWith([{ jobId: 'job-late', kind: 'image' }], expect.anything())
      handlers.onEvent({ event: 'done', data: { reason: 'finished' } }); return vi.fn()
    } })
})
