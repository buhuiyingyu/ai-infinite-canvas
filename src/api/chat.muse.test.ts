// 验证 Muse 请求、BFF 错误、SSE 传输及取消，不保留旧聊天协议分支。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { agentsChatRunEventsStream, agentsChatStream, abortAgentsChatRun, resumeAgentsChatRun, createMuseCanvasSession } from './chat'
import { getMemoryContext } from './memory'
import { apiFetch, request } from './client'
import { createAssetRegistrationBatch, getAssetRegistrationBatch } from './assetRegistration'

import { buildChatSendRequestPayload } from '@/page/canvaspage/chat/chatSendRequest'
import { collectChatAuditUrls } from '@/page/canvaspage/chat/chatAuditMaterials'
import { formatAgentsStreamErrorMessage } from '@/page/canvaspage/chat/agentsStreamError'

vi.mock('./client', async (original) => ({
  ...await original<typeof import('./client')>(), apiFetch: vi.fn(), request: vi.fn(),
}))

beforeEach(() => { vi.resetAllMocks() })

it('BFF 业务失败保留运行身份和错误码，取消失败不伪造成功', async () => {
  for (const status of [200, 409]) {
    vi.mocked(apiFetch).mockResolvedValueOnce(new Response(JSON.stringify({
      code: 409, msg: '已有运行', data: { errorCode: 'TURN_IN_PROGRESS', runId: 'running' },
    }), { status }))
    await expect(abortAgentsChatRun({ sessionId: 'session', runId: 'run' })).rejects.toMatchObject({
      status: 409, code: 'TURN_IN_PROGRESS', details: { errorCode: 'TURN_IN_PROGRESS', runId: 'running' },
    })
  }
})

it.each(['chat', 'events'] as const)('%s 开流保留内容类型校验和取消传播', async endpoint => {
  // 两个公开入口共享相同的取消约束，使用未结束的流检查 reader 回收。
  const open = (signal: AbortSignal, onError: (error: Error) => void) => endpoint === 'chat'
    ? agentsChatStream({ sessionId: 'session', requestId: 'be64581d-cef5-4f42-b480-858236203649', prompt: '', projectId: 'p', flowId: 'f', museMode: 'agent' }, { onEvent: vi.fn(), onError }, signal)
    : agentsChatRunEventsStream({ sessionId: 'session', runId: 'run' }, { onEvent: vi.fn(), onError }, signal)
  vi.mocked(apiFetch).mockResolvedValueOnce(new Response('{}', { headers: { 'Content-Type': 'application/json' } }))
  await expect(open(new AbortController().signal, vi.fn())).rejects.toThrow('响应不是事件流')
  const cancel = vi.fn()
  vi.mocked(apiFetch).mockResolvedValueOnce(new Response(new ReadableStream({ cancel }), { headers: { 'Content-Type': 'text/event-stream' } }))
  const controller = new AbortController()
  const onError = vi.fn()
  const detach = await open(controller.signal, onError)
  const requestSignal = vi.mocked(apiFetch).mock.lastCall![1]!.signal!
  controller.abort()
  expect(requestSignal.aborted).toBe(true)
  detach()
  await vi.waitFor(() => expect(cancel).toHaveBeenCalledTimes(1))
  expect(onError).not.toHaveBeenCalled()
})

it('只有 done 正常结束，result 后 EOF 和损坏事件仍报告连接错误', async () => {
  for (const body of [
    'event: result\ndata: {"messageId":"m","text":"结束正文"}\n\n',
    'event: initial\ndata: {"requestId":"invalid","runId":"r"}\n\n',
  ]) {
    vi.mocked(apiFetch).mockResolvedValueOnce(new Response(body, { headers: { 'Content-Type': 'text/event-stream' } }))
    const onError = vi.fn()
    await agentsChatRunEventsStream({ sessionId: 'session', runId: 'run' }, { onEvent: vi.fn(), onError })
    await vi.waitFor(() => expect(onError).toHaveBeenCalledTimes(1))
  }
})

it('发送构造使用 projectId 与小写 flowId', () => {
  const payload = buildChatSendRequestPayload({ requestText: '生成海报', selectedSkills: [], requestSessionKey: 'session',
    currentProjectId: 'project', currentFlowId: 'flow', userMessageId: 'be64581d-cef5-4f42-b480-858236203649' })
  expect(payload).toMatchObject({ projectId: 'project', flowId: 'flow' })
  expect(payload).not.toHaveProperty('FlowId')
  expect(payload).not.toHaveProperty('canvasProjectId')
  expect(payload).not.toHaveProperty('canvasFlowId')
})



it('审核仅提交去重后的 GCS 存储地址，保留资产服务根路径和编码后的批次 ID', async () => {
  vi.mocked(request).mockResolvedValue({ code: 200, data: { batchId: 'batch/1', items: [] } })
  const signal = new AbortController().signal
  const items = collectChatAuditUrls([
    { kind: 'image', storageUrl: 'gs://bucket/image.png' },
    { kind: 'video', storageUrl: 'gs://bucket/video.mp4' },
    { kind: 'image', storageUrl: 'https://example.test/image.png' },
    { kind: 'entity', auditViews: [
      { type: 'main', url: 'gs://bucket/image.png' },
      { type: 'triple', http_url: 'https://example.test/side.png' },
    ] },
  ])
  await createAssetRegistrationBatch(items, signal)
  expect(request).toHaveBeenNthCalledWith(1, { baseURL: '', url: '/asset/v1/byteplus/asset-registration-batches',
    method: 'POST', data: { storageProvider: 'GCS', items: ['gs://bucket/image.png', 'gs://bucket/video.mp4'] }, signal })
  await getAssetRegistrationBatch('batch/1', signal)
  expect(request).toHaveBeenNthCalledWith(2, { baseURL: '', url: '/asset/v1/byteplus/asset-registration-batches/batch%2F1',
    method: 'GET', signal })
})

// 返回 BFF 包装响应，避免测试依赖真实接口和身份信息。
function respond(data: unknown) {
  vi.mocked(apiFetch).mockResolvedValueOnce(new Response(JSON.stringify({ code: 200, msg: 'ok', data })))
}

// 提供带毫秒 id 的正常终止流。
function streamResponse() {
  vi.mocked(apiFetch).mockResolvedValueOnce(new Response('id: 1794300000000\nevent: done\ndata: {"reason":"finished"}\n\n', { headers: { 'Content-Type': 'text/event-stream' } }))
}

describe('muse_canvas 最终 API 契约', () => {
  it('发消息保留下划线字段并将引用 ID 包装为数组，保留素材、参数及冻结载荷', async () => {
    const muse = { sessionId: 'session', requestId: 'be64581d-cef5-4f42-b480-858236203649', prompt: '生成图片', museMode: 'image' as const,
      museRefs: [{ type: 'image' as const, id: 'node-a', name: '图 A', range: [[0, 4]] as [number, number][] }, { type: 'text' as const, id: 'node-b', name: '文案' }],
      museAssets: [{ id: 'asset', resultData: { nodes: [{ id: 'node-a', content: { resultId: 'result' } }] } }],
      generationOptions: { image: { model: 'image-model', params: { aspect_ratio: '1:1', resolution: '1k', count: 0, enabled: false, custom: null } } },
      skillRefs: [{ key: 'draw', name: '绘画', range: [[5, 8]] as [number, number][] }], projectId: 'p', flowId: 'f' }
    const snapshot = structuredClone(muse)
    streamResponse()
    const events = vi.fn()
    await agentsChatStream(muse, { onEvent: events })
    expect(apiFetch).toHaveBeenLastCalledWith('/agent-api/v1/agent/canvas/public/agents/chat', expect.objectContaining({
      method: 'POST', headers: expect.objectContaining({ 'X-Agent-Name': 'muse_canvas', Accept: 'text/event-stream' }),
    }))
    expect(JSON.parse(String(vi.mocked(apiFetch).mock.calls[0][1]?.body))).toEqual({
      session_id: 'session', request_id: muse.requestId, prompt: muse.prompt, muse_mode: 'image', project_id: 'p', flow_id: 'f',
      skill_refs: muse.skillRefs, muse_assets: muse.museAssets, generation_options: muse.generationOptions,
      muse_refs: [{ type: 'image', ids: ['node-a'], name: '图 A', range: [[0, 4]] }, { type: 'text', ids: ['node-b'], name: '文案' }],
    })
    expect(muse).toEqual(snapshot)
    await vi.waitFor(() => expect(events).toHaveBeenCalled())
    expect(events.mock.calls[0][0].seq).toBeUndefined()
  })

  it('resume、abort 和 events 使用新路径及 sessionId，接回不带 afterSeq', async () => {
    respond({ accepted: true })
    await resumeAgentsChatRun({ session_id: 'session', run_id: 'run', action_id: 'ask', card_type: 'ask_user', action: 'submit', data: { answers: { q: 'a' } } })
    expect(apiFetch).toHaveBeenLastCalledWith('/agent-api/v1/agent/canvas/public/agents/chat/resume', expect.objectContaining({ body: JSON.stringify({ session_id: 'session', run_id: 'run', action_id: 'ask', card_type: 'ask_user', action: 'submit', data: { answers: { q: 'a' } } }) }))
    respond({ aborted: true })
    expect(await abortAgentsChatRun({ sessionId: 'session', runId: 'run' })).toEqual({ aborted: true })
    expect(apiFetch).toHaveBeenLastCalledWith('/agent-api/v1/agent/canvas/public/agents/chat/abort', expect.objectContaining({ body: JSON.stringify({ sessionId: 'session', runId: 'run' }) }))
    streamResponse()
    await agentsChatRunEventsStream({ sessionId: 'session', runId: 'run', afterMessageId: 'msg:1' }, { onEvent: vi.fn() })
    expect(apiFetch).toHaveBeenLastCalledWith('/agent-api/v1/agent/canvas/public/agents/chat/events?sessionId=session&runId=run&afterMessageId=msg%3A1', expect.anything())
    for (const [, init] of vi.mocked(apiFetch).mock.calls) {
      expect(init?.headers).toMatchObject({ 'X-Agent-Name': 'muse_canvas' })
    }
  })

  it('仅 Todo 可用空 data 提交继续，其他卡及额外参数在发出前拒绝', async () => {
    const request = { session_id: 'session', run_id: 'original', action_id: 'review', card_type: 'todo_list', action: 'continue', data: {} } as const
    respond({ accepted: true })
    await expect(resumeAgentsChatRun(request)).resolves.toEqual({ accepted: true })
    expect(apiFetch).toHaveBeenCalledWith('/agent-api/v1/agent/canvas/public/agents/chat/resume', expect.objectContaining({
      method: 'POST', body: JSON.stringify(request),
    }))
    // 用各自合法的业务数据排除因 data 缺字段而误通过的情况。
    for (const card of [
      { card_type: 'ask_user', data: { answers: { q: 'a' } } },
      { card_type: 'generation_checklist', data: { checklist_id: 'list', version: 1, selected_item_ids: ['item'] } },
    ]) {
      await expect(resumeAgentsChatRun({ ...request, ...card } as never)).rejects.toThrow('卡片动作格式无效')
    }
    await expect(resumeAgentsChatRun({ ...request, data: { point: 1 } } as never)).rejects.toThrow('卡片动作格式无效')
    expect(apiFetch).toHaveBeenCalledTimes(1)
  })

  it('会话申请固定使用同源完整路径并保留身份及回执校验', async () => {
    respond({ session_id: 'session' })
    expect(await createMuseCanvasSession()).toBe('session')
    expect(apiFetch).toHaveBeenLastCalledWith('/agent-api/v1/agent/session', expect.objectContaining({
      method: 'GET', headers: expect.objectContaining({ 'X-Agent-Name': 'muse_canvas', Accept: 'application/json' }),
    }))
    respond({ session_id: '' })
    await expect(createMuseCanvasSession()).rejects.toThrow('申请会话失败')
  })

  it('历史直接发送请求并保留默认页大小和取消信号', async () => {
    const signal = new AbortController().signal
    const page = { items: [], nextCursor: null, hasMore: false, total: null, activeRun: null }
    respond(page)
    expect(await getMemoryContext({ sessionId: 'session' }, signal)).toEqual(page)
    expect(apiFetch).toHaveBeenLastCalledWith('/agent-api/v1/agent/canvas/memory/context', expect.objectContaining({
      signal, body: JSON.stringify({ sessionId: 'session', size: 20 }),
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-Agent-Name': 'muse_canvas' },
    }))
    expect(request).not.toHaveBeenCalled()
    const extended = { ...page, hasMore: 'service-value', extension: true }
    respond(extended)
    expect(await getMemoryContext({ sessionId: 'session' })).toEqual(extended)
  })
})

it('旧驼峰或额外决定字段不能进入六字段动作请求', async () => {
  await expect(resumeAgentsChatRun({ sessionId: 's', runId: 'r', actionId: 'a', answers: { q: '答' }, decision: 'confirm' } as never)).rejects.toMatchObject({
    message: '卡片动作格式无效，请恢复会话后重试',
  })
  expect(apiFetch).not.toHaveBeenCalled()
})

it.each([
  ['{', '对话事件正文格式无效，请恢复连接'],
])('损坏事件 %s 通过原错误回调展示中文提示', async (body, message) => {
  vi.mocked(apiFetch).mockResolvedValueOnce(new Response(`event: initial\ndata: ${body}\n\n`, { headers: { 'Content-Type': 'text/event-stream' } }))
  const onError = vi.fn()
  const onEvent = vi.fn()
  await agentsChatRunEventsStream({ sessionId: 's', runId: 'r' }, { onEvent, onError })
  await vi.waitFor(() => expect(onError).toHaveBeenCalledTimes(1))
  expect(onError.mock.calls[0][0]).toMatchObject({ message, ...(body === '{' ? { cause: expect.any(SyntaxError) } : {}) })
  expect(onEvent).not.toHaveBeenCalled()
})

it('流内业务错误保留正文和错误码，页面标签使用中文', () => {
  expect(formatAgentsStreamErrorMessage({ message: '生成失败', code: 'GENERATE_FAILED' })).toBe('生成失败\n错误码：GENERATE_FAILED')
  expect(formatAgentsStreamErrorMessage({ message: '', code: 'UNKNOWN' })).toBe('对话流失败\n错误码：UNKNOWN')
})

// 覆盖非 Mock 主入口的 SSE 分发，直接保留媒体字段。
it('项目聊天的传输保留 node_id、公开结果和零时长', async () => {
  const media = { message_id: 'm', part_index: 1, job_id: 'job-direct', node_id: 'node-direct', asset_id: 'asset-direct',
    kind: 'video', result: { url: 'https://example.test/direct.mp4', thumbnail_url: null, width: 720, height: 1280, duration_ms: 0, mime_type: 'video/mp4' } }
  vi.mocked(apiFetch).mockResolvedValueOnce(new Response(`event: media.completed\ndata: ${JSON.stringify(media)}\n\nevent: done\ndata: {"reason":"aborted"}\n\n`, { headers: { 'Content-Type': 'text/event-stream' } }))
  const onEvent = vi.fn()
  const onError = vi.fn()
  await agentsChatStream({ sessionId: 'session', requestId: 'be64581d-cef5-4f42-b480-858236203649', prompt: '生成视频',
    museMode: 'agent', projectId: 'project', flowId: 'flow' }, { onEvent, onError }, new AbortController().signal)
  await vi.waitFor(() => expect(onEvent).toHaveBeenCalledTimes(2))
  expect(onEvent).toHaveBeenCalledWith({ event: 'media.completed', data: media })
  expect(onError).not.toHaveBeenCalled()
})

// 回归用户遇到的多参考视频请求：缺字段和未匹配的参数也必须到达接口。
it('多参考参数直接提交，展示 Chat 返回的校验错误', async () => {
  const payload = { sessionId: 'session', requestId: 'be64581d-cef5-4f42-b480-858236203649',
    projectId: 'project', flowId: 'flow', museMode: 'video' as const, prompt: '',
    skillRefs: [{ key: 'first', name: '一' }, { key: 'second', name: '二' }], generationOptions: { video: { model: '',
      params: { capability: 'multi_reference_to_video', duration_seconds: 'invalid', custom: { keep: true } } } } }
  vi.mocked(apiFetch).mockResolvedValueOnce(new Response(JSON.stringify({ code: 422, msg: '后端：视频参数需要调整' }), { status: 422 }))
  await expect(agentsChatStream(payload, { onEvent: vi.fn() })).rejects.toThrow('后端：视频参数需要调整')
  expect(apiFetch).toHaveBeenCalledTimes(1)
  expect(JSON.parse(String(vi.mocked(apiFetch).mock.calls[0][1]?.body))).toEqual({
    session_id: payload.sessionId, request_id: payload.requestId, project_id: payload.projectId, flow_id: payload.flowId,
    muse_mode: payload.museMode, prompt: '', skill_refs: payload.skillRefs, generation_options: payload.generationOptions,
  })
})

// 重放同连接 id 不重复追加正文，另一连接的 id 集合独立。
it('SSE id 只在当前连接去重，不作跨连接游标', async () => {
  const chunk = 'id: frame-1\nevent: output_text.delta\ndata: {"message_id":"m","part_index":1,"delta":"正文"}\n\n'
  for (let connection = 0; connection < 2; connection++) {
    vi.mocked(apiFetch).mockResolvedValueOnce(new Response(chunk + chunk + 'id: frame-2\nevent: done\ndata: {"reason":"finished"}\n\n', { headers: { 'Content-Type': 'text/event-stream' } }))
    const onEvent = vi.fn()
    await agentsChatRunEventsStream({ sessionId: 's', runId: 'r' }, { onEvent })
    await vi.waitFor(() => expect(onEvent).toHaveBeenCalledTimes(2))
    expect(onEvent.mock.calls[0][0]).toMatchObject({ event: 'output_text.delta', data: { delta: '正文' } })
  }
})
