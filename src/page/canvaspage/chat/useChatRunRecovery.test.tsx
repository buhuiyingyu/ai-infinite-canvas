// @vitest-environment jsdom
// 验证会话初始化、恢复及隔离；断线耗尽和联网重试的专项回归见 useChatReconnect.test.tsx。
import { installChatWindowLocks } from './chatWindowSync.testUtils'
import React from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { getMemoryContext } from '@/api/memory'
import type { ChatMessage } from '@/stores/chatRuntimeStore'
import { attachMuseCanvasActiveRun, type ChatRecoveryReason, type MuseCanvasRunDeps, type MuseCanvasRunControl } from './museCanvasRun'
import { readActiveChatRunPointer, writeActiveChatRunPointer } from './chatRunRecovery'
import { useChatRunRecovery } from './useChatRunRecovery'
import { clearChatCancellation, hasChatCancellation, requestChatCancellation } from './chatCancellation'
import { chatStorageKey } from './chatStorage'
import { subscribeChatWindowChanges } from './chatWindowSync'
import { reconcileChatJobs } from './chatJobs'
import { useHomeChatEntryStore } from '@/stores/homeChatEntryStore'
import { useUIStore } from '@/stores/uiStore'
import { writePendingChatSubmission } from './chatRunRecovery'
import { clearChatCancellationStates, writeChatCancellationState, findChatCancellation } from './chatCancellationState'

vi.mock('@/api/memory', () => ({ getMemoryContext: vi.fn() }))
vi.mock('./museCanvasRun', () => ({ attachMuseCanvasActiveRun: vi.fn() }))
vi.mock('./chatJobs', () => ({ reconcileChatJobs: vi.fn() }))
;(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
let root: ReturnType<typeof createRoot>
beforeEach(() => { vi.resetAllMocks(); installChatWindowLocks(); localStorage.clear(); clearChatCancellationStates('session'); clearChatCancellation('session'); root = createRoot(document.createElement('div')) })
afterEach(async () => { await React.act(async () => root.unmount()) })

// 构造同一条历史消息，按用例切换服务端活动运行。
function history(activeRun: { runId: string; waiting: boolean; pendingAsk: boolean } | null) {
  return { nextCursor: null, hasMore: false, total: null, activeRun, items: [
    { id: 'assistant', runId: 'run-1', index: 1, role: 'assistant', parts: [{ type: 'output_text', message_id: 'assistant', part_index: 1, text: '历史回复', status: 'completed' }], createdAt: '2026-11-09' },
  ] } as Awaited<ReturnType<typeof getMemoryContext>>
}

// 挂载恢复 Hook 并记录消息、加载状态和发送锁，支持严格模式及同一实例的会话切换。
async function mountRecovery(strict = false) {
  let sessionId = 'session'
  let flowId = 'canvas'
  const controls = new Map<string, MuseCanvasRunControl>()
  let messages: ChatMessage[] = []
  const setError = vi.fn()
  const errors: Record<string, string> = { commandError: '中断请求失败' }
  const deps: MuseCanvasRunDeps = {
    onHistoryPage: vi.fn((_tab, _page, history) => { messages = history }),
    onRuntimeError: (_tabId, source, message) => { errors[source] = message; setError(message) },
    setMessages: updater => { messages = updater(messages) }, setRunning: vi.fn(), registerControl: vi.fn(),
  }
  let recover!: ReturnType<typeof useChatRunRecovery>
  // 每次渲染传入新的会话对象，验证去重按身份而非对象引用判断。
  function Harness() {
    recover = useChatRunRecovery({ museRunDeps: deps, session: { sessionId, projectId: 'project', flowId },
      museRunControlRef: React.useRef(controls),
       currentFlowId: flowId,
      currentProjectId: 'project' })
    return null
  }
  // 保留组件实例重渲染，允许独立改变会话或画布，检查旧作用域的清理。
  const render = async (nextSessionId = sessionId, nextFlowId = flowId) => {
    sessionId = nextSessionId
    flowId = nextFlowId
    await React.act(async () => root.render(strict ? <React.StrictMode><Harness /></React.StrictMode> : <Harness />))
  }
  await render()
  return { deps, errors, setError, render, controls, recover: (reason: ChatRecoveryReason) => recover.recover(sessionId, reason), get loading() { return recover.loading }, get messages() { return messages } }
}

it('历史请求期间保持加载，空页完成后结束加载', async () => {
  let resolve!: (value: Awaited<ReturnType<typeof getMemoryContext>>) => void
  vi.mocked(getMemoryContext).mockReturnValue(new Promise(done => { resolve = done }))
  const result = await mountRecovery(true)
  expect(result.loading).toBe(true)
  await React.act(async () => resolve({ ...history(null), items: [] }))
  expect(result.loading).toBe(false)
  expect(result.messages).toEqual([])
})

it('旧本地取消失败和意图不覆盖接口空闲，也不恢复取消提示', async () => {
  localStorage.setItem(chatStorageKey('run-cancellations', 'session'), JSON.stringify([{ operationId: 'legacy', runId: 'run-1', requestId: '', status: 'failed', updatedAt: 1 }]))
  localStorage.setItem(chatStorageKey('cancellation', 'session'), JSON.stringify({ operationId: 'legacy', runId: 'run-1', requestId: '', attempted: true }))
  vi.mocked(getMemoryContext).mockResolvedValue(history(null))
  const result = await mountRecovery()
  expect(result.deps.setRunning).toHaveBeenLastCalledWith('session', false)
  expect(findChatCancellation('session', 'run-1')).toBeUndefined()
  expect(hasChatCancellation('session')).toBe(false)
})

it.each([null, { runId: 'run-1', waiting: false, pendingAsk: false }, { runId: 'run-1', waiting: true, pendingAsk: true }, { runId: 'other-run', waiting: false, pendingAsk: false }])('取消失败触发一次状态核对，按接口 %j 决定解锁或续接', async activeRun => {
  vi.mocked(getMemoryContext).mockResolvedValue(history(null))
  const result = await mountRecovery()
  writeActiveChatRunPointer({ sessionKey: 'session', runId: 'run-1', updatedAt: 1 })
  await React.act(async () => requestChatCancellation('session', 'run-1'))
  vi.mocked(getMemoryContext).mockResolvedValue(history(activeRun))
  await React.act(async () => writeChatCancellationState('session', { ...findChatCancellation('session', 'run-1')!, status: 'failed' }))
  expect(getMemoryContext).toHaveBeenCalledTimes(2)
  if (activeRun) {
    expect(attachMuseCanvasActiveRun).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ activeRun }))
    if (activeRun.runId === 'run-1' && !activeRun.pendingAsk) expect(findChatCancellation('session', 'run-1')).toMatchObject({ status: 'failed', resumedRunId: 'run-1' })
    else expect(findChatCancellation('session', 'run-1')).toBeUndefined()
  } else {
    expect(result.deps.setRunning).toHaveBeenLastCalledWith('session', false)
    expect(findChatCancellation('session', 'run-1')).toBeUndefined()
  }
})

it('取消失败后的状态查询失败不循环重试或伪造成功', async () => {
  vi.mocked(getMemoryContext).mockResolvedValue(history(null))
  await mountRecovery()
  writeActiveChatRunPointer({ sessionKey: 'session', runId: 'run-1', updatedAt: 1 })
  await React.act(async () => requestChatCancellation('session', 'run-1'))
  vi.mocked(getMemoryContext).mockRejectedValue(new Error('查询失败'))
  await React.act(async () => writeChatCancellationState('session', { ...findChatCancellation('session', 'run-1')!, status: 'failed' }))
  expect(getMemoryContext).toHaveBeenCalledTimes(2)
  expect(findChatCancellation('session', 'run-1')?.status).toBe('failed')
})

it('接口核对期间再次点击取消，迟到空闲响应不能清除新取消或解锁', async () => {
  writeActiveChatRunPointer({ sessionKey: 'session', runId: 'run-1', updatedAt: 1 })
  writeChatCancellationState('session', { operationId: 'old', runId: 'run-1', requestId: '', status: 'failed' })
  let finish!: (value: Awaited<ReturnType<typeof getMemoryContext>>) => void
  vi.mocked(getMemoryContext).mockReturnValue(new Promise(resolve => { finish = resolve }))
  const result = await mountRecovery()
  await React.act(async () => requestChatCancellation('session', 'run-1'))
  expect(vi.mocked(getMemoryContext).mock.calls[0][1]?.aborted).toBe(true)
  await React.act(async () => finish(history(null)))
  expect(findChatCancellation('session', 'run-1')?.status).toBe('cancelling')
  expect(result.deps.setRunning).not.toHaveBeenCalledWith('session', false)
  expect(result.deps.onHistoryPage).not.toHaveBeenCalled()
})

it.each([null, { runId: 'unrelated-run', waiting: false, pendingAsk: false }])('未知请求取消失败后按接口 %j 恢复，不把未知请求绑定到其他运行', async activeRun => {
  const requestId = '00000000-0000-4000-8000-000000000123'
  writePendingChatSubmission({ sessionId: 'session', requestId, projectId: 'project', flowId: 'canvas', prompt: '生成', museMode: 'agent' }, { text: '生成' })
  writeChatCancellationState('session', { operationId: 'cancel-unknown', requestId, runId: '', status: 'failed' })
  vi.mocked(getMemoryContext).mockResolvedValue(history(activeRun))
  const result = await mountRecovery()
  if (activeRun) {
    expect(attachMuseCanvasActiveRun).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ activeRun }))
    expect(readActiveChatRunPointer('session')).toMatchObject({ runId: activeRun.runId })
    expect(readActiveChatRunPointer('session')?.requestId).toBeUndefined()
  } else {
    expect(result.deps.setRunning).toHaveBeenLastCalledWith('session', false)
    expect(attachMuseCanvasActiveRun).not.toHaveBeenCalled()
    expect(readActiveChatRunPointer('session')).toBeNull()
  }
  expect(reconcileChatJobs).toHaveBeenCalled()
  expect(findChatCancellation('session', '', requestId)).toBeUndefined()
  expect(findChatCancellation('session', 'unrelated-run')).toBeUndefined()
  await React.act(async () => result.recover('state-changed'))
  expect(getMemoryContext).toHaveBeenCalledTimes(2)
})

it('切换会话后旧请求结束不清除新会话加载，当前请求失败时结束加载', async () => {
  let resolveOld!: (value: Awaited<ReturnType<typeof getMemoryContext>>) => void
  let rejectNew!: (error: Error) => void
  vi.mocked(getMemoryContext)
    .mockReturnValueOnce(new Promise(done => { resolveOld = done }))
    .mockReturnValueOnce(new Promise((_done, reject) => { rejectNew = reject }))
  const result = await mountRecovery()
  await result.render('next-session')
  expect(result.loading).toBe(true)
  await React.act(async () => resolveOld(history(null)))
  expect(result.loading).toBe(true)
  await React.act(async () => rejectNew(new Error('历史请求失败')))
  expect(result.loading).toBe(false)
})

it('无活动运行时历史完成恢复并解锁，清理临时指针', async () => {
  writeActiveChatRunPointer({ sessionKey: 'session', runId: 'real-run', updatedAt: Date.now() })
  vi.mocked(getMemoryContext).mockResolvedValue(history(null))
  const result = await mountRecovery()
  expect(getMemoryContext).toHaveBeenCalledWith({ sessionId: 'session' }, expect.any(AbortSignal))
  expect(attachMuseCanvasActiveRun).not.toHaveBeenCalled()
  expect(result.messages[0].content).toBe('历史回复')
  expect(result.deps.setRunning).toHaveBeenLastCalledWith('session', false)
  expect(readActiveChatRunPointer('session')).toBeNull()
})

it('StrictMode 首页交接复用初始化查询，看到本轮用户后同步历史并消费标识', async () => {
  vi.useFakeTimers()
  const entry = { projectId: 'project', flowId: 'canvas', sessionId: 'session', requestId: '00000000-0000-4000-8000-000000000123', runId: 'home-run' }
  useUIStore.setState({ currentProject: { id: 'project', name: '项目' }, currentFlow: { id: 'canvas', name: '画布', source: 'server' } })
  writePendingChatSubmission({ projectId: entry.projectId, flowId: entry.flowId, sessionId: entry.sessionId, requestId: entry.requestId, prompt: '首页正文', museMode: 'agent', museRefs: [] }, { text: '首页正文' })
  writeActiveChatRunPointer({ sessionKey: entry.sessionId, requestId: entry.requestId, runId: entry.runId, updatedAt: 1 })
  useHomeChatEntryStore.getState().setEntry(entry)
  const empty = { items: [], nextCursor: null, hasMore: false, total: null, activeRun: null }
  vi.mocked(getMemoryContext).mockResolvedValueOnce(empty).mockResolvedValueOnce({ ...empty, items: [{
    id: entry.runId, runId: entry.runId, role: 'user', content: '首页正文', createdAt: '', skills: [], museAssets: [], museRefs: [],
  }] })
  try {
    const result = await mountRecovery(true)
    expect(getMemoryContext).toHaveBeenCalledTimes(1)
    expect(useHomeChatEntryStore.getState().entry).toEqual(entry)
    await React.act(async () => { await vi.advanceTimersByTimeAsync(1000) })
    expect(getMemoryContext).toHaveBeenCalledTimes(2)
    expect(result.messages[0].content).toBe('首页正文')
    expect(result.deps.onHistoryPage).toHaveBeenCalledTimes(1)
    expect(useHomeChatEntryStore.getState().entry).toBeNull()
  } finally { useHomeChatEntryStore.setState({ entry: null }); vi.useRealTimers() }
})

it('活动运行仅从历史 activeRun 续接并保持输入锁', async () => {
  const activeRun = { runId: 'run-1', waiting: true, pendingAsk: false }
  vi.mocked(getMemoryContext).mockResolvedValue(history(activeRun))
  vi.mocked(attachMuseCanvasActiveRun).mockResolvedValue(true)
  const result = await mountRecovery()
  expect(attachMuseCanvasActiveRun).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
    activeRun, tabId: 'session', sessionKey: 'session',
  }))
  expect(result.deps.setRunning).not.toHaveBeenCalledWith('session', false)
  expect(readActiveChatRunPointer('session')?.runId).toBe('run-1')
})

it('最近历史为空仍按 activeRun 恢复，不能根据消息窗口判定空闲', async () => {
  const response = history({ runId: 'outside-window', waiting: true, pendingAsk: true })
  response.items = []
  vi.mocked(getMemoryContext).mockResolvedValue(response)
  vi.mocked(attachMuseCanvasActiveRun).mockResolvedValue(true)
  const result = await mountRecovery()
  expect(result.messages).toEqual([])
  expect(attachMuseCanvasActiveRun).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ activeRun: response.activeRun }))
  expect(result.deps.setRunning).not.toHaveBeenCalledWith('session', false)
  expect(readActiveChatRunPointer('session')?.runId).toBe('outside-window')
})

it('历史转换失败时保留原运行和取消意图，不先写入空闲状态', async () => {
  writeActiveChatRunPointer({ sessionKey: 'session', runId: 'original-run', updatedAt: 1 })
  requestChatCancellation('session')
  writeChatCancellationState('session', { ...findChatCancellation('session', 'original-run')!, status: 'failed' })
  const response = history(null)
  // 模拟消息转换异常；即使接口校验被桩替换，状态提交仍应在转换完成之后。
  response.items = [null as unknown as typeof response.items[number]]
  vi.mocked(getMemoryContext).mockResolvedValue(response)
  const result = await mountRecovery()
  expect(result.setError).toHaveBeenLastCalledWith(expect.any(String))
  expect(readActiveChatRunPointer('session')?.runId).toBe('original-run')
  expect(hasChatCancellation('session')).toBe(true)
  expect(result.deps.setRunning).toHaveBeenLastCalledWith('session', true)
})

it('历史查询失败时保留本地锁与错误供明确恢复', async () => {
  vi.mocked(getMemoryContext).mockRejectedValue(new Error('历史暂不可用'))
  const result = await mountRecovery()
  expect(result.setError).toHaveBeenLastCalledWith('历史暂不可用')
  expect(result.errors.historyLoadError).toBe('历史暂不可用')
  expect(result.deps.setRunning).toHaveBeenLastCalledWith('session', true)
})

it.each([undefined, false, 0, '', {}, { runId: '' }, { runId: 12 }, { runId: 'm_ai_placeholder' }])('接口运行状态 %j 无效时不猜测，后续有效空闲响应才解锁', async activeRun => {
  writeActiveChatRunPointer({ sessionKey: 'session', runId: 'original-run', updatedAt: 1 })
  requestChatCancellation('session')
  writeChatCancellationState('session', { ...findChatCancellation('session', 'original-run')!, status: 'failed' })
  const key = chatStorageKey('recovery', 'session')
  const before = localStorage.getItem(key)
  vi.mocked(getMemoryContext).mockResolvedValue({ ...history(null), activeRun } as never)
  const result = await mountRecovery()
  expect(result.errors.recoveryError).toBe('运行状态未确认，请重新查询对话记录')
  expect(localStorage.getItem(key)).toBe(before)
  expect(hasChatCancellation('session')).toBe(true)
  expect(result.deps.setRunning).not.toHaveBeenCalledWith('session', false)
  expect(attachMuseCanvasActiveRun).not.toHaveBeenCalled()
  expect(result.deps.onHistoryPage).not.toHaveBeenCalled()
  const control = { runId: () => 'original-run', ready: Promise.resolve(), detach: vi.fn(), forceAbort: vi.fn(), abortWhenReady: vi.fn() }
  result.controls.set('session', control)
  await React.act(async () => result.recover('state-changed'))
  expect(control.detach).not.toHaveBeenCalled()
  expect(localStorage.getItem(key)).toBe(before)
  vi.mocked(getMemoryContext).mockResolvedValue(history(null))
  await React.act(async () => result.recover('state-changed'))
  expect(readActiveChatRunPointer('session')).toBeNull()
  expect(hasChatCancellation('session')).toBe(false)
  expect(getMemoryContext).toHaveBeenCalledTimes(3)
  expect(result.deps.setRunning).toHaveBeenLastCalledWith('session', false)
})

it('接口活动运行优先于当前页面旧成功提示，其他新轮仍可恢复', async () => {
  writeChatCancellationState('session', { operationId: 'cancel', runId: 'run-1', requestId: '', status: 'cancelled' })
  vi.mocked(getMemoryContext).mockResolvedValue(history({ runId: 'run-1', waiting: false, pendingAsk: false }))
  const result = await mountRecovery()
  expect(result.messages).toHaveLength(1)
  expect(attachMuseCanvasActiveRun).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ activeRun: expect.objectContaining({ runId: 'run-1' }) }))
  expect(result.deps.setRunning).not.toHaveBeenCalledWith('session', false)
  expect(findChatCancellation('session', 'run-1')).toBeUndefined()
  writeActiveChatRunPointer({ sessionKey: 'session', runId: 'new-run', updatedAt: 2 })
  vi.mocked(getMemoryContext).mockResolvedValue(history({ runId: 'new-run', waiting: false, pendingAsk: false }))
  await React.act(async () => result.recover('state-changed'))
  expect(attachMuseCanvasActiveRun).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ activeRun: expect.objectContaining({ runId: 'new-run' }) }))
})

it('停止时中止本轮在途历史查询，迟到结果不回写、不续流、不自动重查', async () => {
  writeActiveChatRunPointer({ sessionKey: 'session', runId: 'run-1', updatedAt: 1 })
  let finish!: (value: Awaited<ReturnType<typeof getMemoryContext>>) => void
  vi.mocked(getMemoryContext).mockReturnValue(new Promise(resolve => { finish = resolve }))
  const result = await mountRecovery()
  await React.act(async () => requestChatCancellation('session', 'run-1'))
  expect(vi.mocked(getMemoryContext).mock.calls[0][1]?.aborted).toBe(true)
  await React.act(async () => finish(history({ runId: 'run-1', waiting: false, pendingAsk: false })))
  expect(result.deps.onHistoryPage).not.toHaveBeenCalled()
  expect(attachMuseCanvasActiveRun).not.toHaveBeenCalled()
  expect(getMemoryContext).toHaveBeenCalledTimes(1)
})

it('历史查询失败时已有真实订阅仍保持运行锁', async () => {
  vi.mocked(getMemoryContext).mockResolvedValue(history(null))
  const result = await mountRecovery()
  const control = { runId: () => 'active-run', ready: Promise.resolve(), detach: vi.fn(), forceAbort: vi.fn(), abortWhenReady: vi.fn() }
  result.controls.set('session', control)
  vi.mocked(getMemoryContext).mockRejectedValue(new Error('查询失败'))
  vi.mocked(result.deps.setRunning).mockClear()
  await React.act(async () => result.recover('state-changed'))
  expect(result.controls.get('session')).toBe(control)
  expect(result.deps.setRunning).toHaveBeenLastCalledWith('session', true)
  expect(result.deps.setRunning).not.toHaveBeenCalledWith('session', false)
})


it('卸载后的命令迟到回调不能重新启动历史查询或连接', async () => {
  vi.mocked(getMemoryContext).mockResolvedValue(history(null))
  const result = await mountRecovery()
  await React.act(async () => root.unmount())
  await result.recover('command-uncertain')
  expect(getMemoryContext).toHaveBeenCalledTimes(1)
})

it('历史空闲响应迟到时不能清掉其他窗口刚写入的新运行', async () => {
  let finish!: (value: Awaited<ReturnType<typeof getMemoryContext>>) => void
  vi.mocked(getMemoryContext).mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
  vi.mocked(getMemoryContext).mockResolvedValue(history({ runId: 'new-run', waiting: false, pendingAsk: false }))
  const result = await mountRecovery()
  writeActiveChatRunPointer({ sessionKey: 'session', runId: 'new-run', updatedAt: 1 })
  await React.act(async () => finish(history(null)))
  expect(getMemoryContext).toHaveBeenCalledTimes(2)
  expect(readActiveChatRunPointer('session')?.runId).toBe('new-run')
  expect(result.deps.setRunning).not.toHaveBeenCalledWith('session', false)
})

it.each([false, true])('StrictMode 初始化只查一次，空数据=%s 也完成，聚焦和重渲染不重查', async empty => {
  const response = history(null)
  if (empty) response.items = []
  vi.mocked(getMemoryContext).mockResolvedValue(response)
  const result = await mountRecovery(true)
  for (let i = 0; i < 3; i++) {
    await result.render()
    await React.act(async () => {
      window.dispatchEvent(new Event('focus'))
      await result.recover('initial-load')
    })
  }
  expect(getMemoryContext).toHaveBeenCalledTimes(1)
  expect(result.deps.onHistoryPage).toHaveBeenCalledTimes(1)
  expect(result.messages).toHaveLength(empty ? 0 : 1)
  expect(result.deps.setRunning).toHaveBeenLastCalledWith('session', false)
})

it('初始化未返回时重复初始化和聚焦不排队追加请求', async () => {
  let finish!: (value: Awaited<ReturnType<typeof getMemoryContext>>) => void
  vi.mocked(getMemoryContext).mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
  const result = await mountRecovery(true)
  await React.act(async () => {
    await result.recover('initial-load')
    window.dispatchEvent(new Event('focus'))
    await result.recover('initial-load')
  })
  await React.act(async () => finish({ ...history(null), items: [] }))
  expect(getMemoryContext).toHaveBeenCalledTimes(1)
  expect(result.deps.onHistoryPage).toHaveBeenCalledTimes(1)
})

it('初始化失败不自动重试，状态变化时仍能加载空历史', async () => {
  vi.mocked(getMemoryContext).mockRejectedValueOnce(new Error('历史暂不可用'))
  const result = await mountRecovery(true)
  await result.render()
  await React.act(async () => {
    window.dispatchEvent(new Event('focus'))
    await result.recover('initial-load')
  })
  expect(getMemoryContext).toHaveBeenCalledTimes(1)
  expect(result.errors.historyLoadError).toBe('历史暂不可用')
  expect(result.deps.onHistoryPage).not.toHaveBeenCalled()
  vi.mocked(getMemoryContext).mockResolvedValue({ ...history(null), items: [] })
  await React.act(async () => result.recover('state-changed'))
  expect(getMemoryContext).toHaveBeenCalledTimes(2)
  expect(result.setError).toHaveBeenCalledTimes(1)
  expect(result.deps.setRunning).toHaveBeenLastCalledWith('session', false)
})

it('初始化期间的命令核对合并为一次后续请求，不被初始化去重吞掉', async () => {
  let finish!: (value: Awaited<ReturnType<typeof getMemoryContext>>) => void
  vi.mocked(getMemoryContext).mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
  vi.mocked(getMemoryContext).mockResolvedValue(history(null))
  const result = await mountRecovery()
  await React.act(async () => {
    await result.recover('command-uncertain')
    await result.recover('initial-load')
    await result.recover('command-uncertain')
  })
  expect(getMemoryContext).toHaveBeenCalledTimes(1)
  await React.act(async () => finish(history(null)))
  expect(getMemoryContext).toHaveBeenCalledTimes(2)
})

it('跨窗口运行身份变化和命令通知仍核对，相同身份通知不反复查询', async () => {
  vi.mocked(getMemoryContext).mockResolvedValue(history(null))
  await mountRecovery()
  vi.mocked(getMemoryContext).mockResolvedValue(history({ runId: 'remote-run', waiting: false, pendingAsk: false }))
  writeActiveChatRunPointer({ sessionKey: 'session', runId: 'remote-run', updatedAt: 1 })
  await React.act(async () => window.dispatchEvent(new StorageEvent('storage', { key: chatStorageKey('recovery', 'session'), storageArea: localStorage })))
  expect(getMemoryContext).toHaveBeenCalledTimes(2)
  expect(attachMuseCanvasActiveRun).toHaveBeenCalledTimes(1)
  await React.act(async () => window.dispatchEvent(new StorageEvent('storage', { key: chatStorageKey('recovery', 'session'), storageArea: localStorage })))
  expect(getMemoryContext).toHaveBeenCalledTimes(2)
  await React.act(async () => window.dispatchEvent(new StorageEvent('storage', { key: chatStorageKey('command', 'session'), storageArea: localStorage })))
  expect(getMemoryContext).toHaveBeenCalledTimes(3)
})
it('切换会话和真正卸载重进重新初始化，旧会话迟到结果不提交', async () => {
  let finish!: (value: Awaited<ReturnType<typeof getMemoryContext>>) => void
  vi.mocked(getMemoryContext).mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
  vi.mocked(getMemoryContext).mockResolvedValue({ ...history(null), items: [] })
  const result = await mountRecovery(true)
  await result.render('other-session')
  expect(getMemoryContext).toHaveBeenCalledTimes(2)
  expect(getMemoryContext).toHaveBeenLastCalledWith({ sessionId: 'other-session' }, expect.any(AbortSignal))
  await React.act(async () => finish(history(null)))
  expect(result.deps.onHistoryPage).toHaveBeenCalledTimes(1)
  expect(result.messages).toEqual([])
  await result.render('session')
  expect(getMemoryContext).toHaveBeenCalledTimes(3)
  await React.act(async () => root.unmount())
  root = createRoot(document.createElement('div'))
  await mountRecovery(true)
  expect(getMemoryContext).toHaveBeenCalledTimes(4)
})

it('关闭聚焦通知仍接收存储变更和清空事件，取消订阅后全部停止', () => {
  const changed = vi.fn()
  const dispose = subscribeChatWindowChanges(changed, { refreshOnFocus: false })
  window.dispatchEvent(new Event('focus'))
  expect(changed).not.toHaveBeenCalled()
  const key = chatStorageKey('recovery', 'session')
  window.dispatchEvent(new StorageEvent('storage', { key, storageArea: localStorage }))
  window.dispatchEvent(new StorageEvent('storage', { key: null, storageArea: localStorage }))
  expect(changed.mock.calls).toEqual([[key], [null]])
  dispose()
  window.dispatchEvent(new StorageEvent('storage', { key, storageArea: localStorage }))
  expect(changed).toHaveBeenCalledTimes(2)
})


it('同一会话切换画布会清理旧连接和排队请求，旧响应不提交', async () => {
  let finish!: (value: Awaited<ReturnType<typeof getMemoryContext>>) => void
  vi.mocked(getMemoryContext).mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
  vi.mocked(getMemoryContext).mockResolvedValue(history(null))
  const result = await mountRecovery()
  const detach = vi.fn(() => result.controls.delete('session'))
  result.controls.set('session', { detach, runId: () => 'old-run', ready: Promise.resolve(), forceAbort: vi.fn(), abortWhenReady: vi.fn() })
  await React.act(async () => result.recover('command-uncertain'))
  await result.render('session', 'other-canvas')
  expect(detach).toHaveBeenCalledTimes(1)
  await React.act(async () => finish(history({ runId: 'old-run', waiting: false, pendingAsk: false })))
  expect(getMemoryContext).toHaveBeenCalledTimes(2)
  expect(result.deps.onHistoryPage).toHaveBeenCalledTimes(1)
  expect(reconcileChatJobs).toHaveBeenCalledTimes(1)
  expect(reconcileChatJobs).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({ canvasFlowId: 'other-canvas' }))
  expect(attachMuseCanvasActiveRun).not.toHaveBeenCalled()
  await React.act(async () => window.dispatchEvent(new StorageEvent('storage', { key: chatStorageKey('command', 'session'), storageArea: localStorage })))
  expect(getMemoryContext).toHaveBeenCalledTimes(3)
})
