// 提供 AI 聊天请求、流式事件订阅与运行管理接口。
import { apiFetch, getClientPageTraceHeaders, readApiEnvelope } from '@/api/client'
import { parseChatStreamEvent, isChatStreamEventName } from '@/api/chatStreamProtocol'
import { createSseEventParser } from '@/api/sse'
import type { MuseChatRequest, MuseStreamEvent } from './museChatProtocol'

// 终止指定运行；独立超时信号不随聊天流关闭，HTTP、业务错误及超时交给取消界面处理。
export async function abortAgentsChatRun(
  input: { sessionId: string; runId: string },
): Promise<{ aborted: boolean }> {
  if (!input.sessionId?.trim() || !input.runId.trim()) throw new Error('中断任务缺少会话或运行 ID')
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 15000)
  try {
    const response = await apiFetch('/agent-api/v1/agent/canvas/public/agents/chat/abort', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-Agent-Name': 'muse_canvas', ...getClientPageTraceHeaders() },
      body: JSON.stringify(input),
      signal: controller.signal,
    })
    const body = await readApiEnvelope<{ aborted: boolean }>(response, '中断任务失败')
    return { aborted: body.aborted === true }
  } catch (error) {
    if (controller.signal.aborted) throw new Error('取消结果待确认，请重试取消')
    throw error
  } finally { clearTimeout(timeout) }
}

// 将会话请求映射为 HTTP 下划线字段及引用 ID 数组，保留原载荷，由 Chat 接口校验业务数据。
export async function agentsChatStream(
  payload: MuseChatRequest,
  handlers: {
    onEvent: (event: MuseStreamEvent) => void
    onOpen?: () => void
    onError?: (error: Error) => void
  },
  signal?: AbortSignal,
): Promise<() => void> {
  const controller = new AbortController()
  if (signal?.aborted) controller.abort()
  signal?.addEventListener('abort', () => controller.abort(), { once: true, signal: controller.signal })
  const response = await apiFetch('/agent-api/v1/agent/canvas/public/agents/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
      'X-Agent-Name': 'muse_canvas',
      ...getClientPageTraceHeaders(),
    },
    body: JSON.stringify({
      session_id: payload.sessionId,
      request_id: payload.requestId,
      prompt: payload.prompt,
      project_id: payload.projectId,
      flow_id: payload.flowId,
      muse_mode: payload.museMode,
      skill_refs: payload.skillRefs,
      // HTTP 引用要求非空 ID 数组；当前每条引用包装一个节点，不改写素材对象内部的 id。
      muse_refs: payload.museRefs?.map(({ id, ...ref }) => ({ ...ref, ids: [id] })),
      muse_assets: payload.museAssets,
      generation_options: payload.generationOptions,
      generation_checklist: payload.generationChecklist,
    }),
    signal: controller.signal,
  })

  // BFF 开流前的拦截（409 带 runId 等）是普通 JSON，抛出的错误带 status、code、details。
  if (response.status !== 200) {
    await readApiEnvelope(response, `对话请求失败: ${response.status}`)
    throw new Error('对话接口必须返回 HTTP 200 事件流')
  }

  if (!response.headers.get('content-type')?.includes('text/event-stream')) throw new Error('响应不是事件流')
  if (!response.body) {
    throw new Error('智能体对话流缺少响应正文')
  }

  handlers.onOpen?.()
  return consumeChatStream(response, controller, handlers)
}

// 按真实运行接回；仅使用完整消息游标。会话控制器自行重连时关闭底层网络重试。
export async function agentsChatRunEventsStream(
  input: {
    sessionId: string
    runId: string
    afterMessageId?: string
    managedRetry?: boolean
  },
  handlers: {
    onEvent: (event: MuseStreamEvent) => void
    onOpen?: () => void
    onError?: (error: Error) => void
  },
  signal?: AbortSignal,
): Promise<() => void> {
  const params = new URLSearchParams({ sessionId: input.sessionId, runId: input.runId, ...(input.afterMessageId ? { afterMessageId: input.afterMessageId } : {}) })
  const controller = new AbortController()
  if (signal?.aborted) controller.abort()
  signal?.addEventListener('abort', () => controller.abort(), { once: true, signal: controller.signal })
  const response = await apiFetch(
    `/agent-api/v1/agent/canvas/public/agents/chat/events?${params}`,
    {
      method: 'GET',
      retryNetworkErrors: !input.managedRetry,
      headers: {
        Accept: 'text/event-stream',
        'X-Agent-Name': 'muse_canvas',
        ...getClientPageTraceHeaders(),
      },
      signal: controller.signal,
    },
  )

  if (response.status !== 200) {
    await readApiEnvelope(response, `续接失败: ${response.status}`)
    throw new Error('续接接口必须返回 HTTP 200 事件流')
  }

  if (!response.headers.get('content-type')?.includes('text/event-stream')) throw new Error('响应不是事件流')
  if (!response.body) {
    throw new Error('智能体运行事件流缺少响应正文')
  }

  handlers.onOpen?.()

  return consumeChatStream(response, controller, handlers)
}

// 发送和恢复共用 SSE 消费器；只认 done，解析或业务回调异常均进入连接恢复。
function consumeChatStream(response: Response, controller: AbortController, handlers: {
  onEvent: (event: MuseStreamEvent) => void
  onError?: (error: Error) => void
}): () => void {
  const reader = response.body!.getReader()
  const decoder = new TextDecoder()
  const parser = createSseEventParser()
  const seenEventIds = new Set<string>()
  let sawDone = false
  let lastActivity = Date.now()
  // 心跳也是原始数据；不能只用业务事件判断连接是否存活。
  const watchdog = setInterval(() => {
    if (!controller.signal.aborted && Date.now() - lastActivity > 60000) {
      handlers.onError?.(new Error('连接长时间无响应，请恢复连接'))
      controller.abort()
      void reader.cancel().catch(() => {})
    }
  }, 15000)
  // 结束或断流时显式释放 reader，关闭本地订阅不会调用后端 abort。
  const detach = () => { controller.abort(); void reader.cancel().catch(() => {}) }
  // SSE JSON 解析失败不能伪装为已结束，也不吞掉状态处理异常。
  const emit = (event: { event: string; data: string; id?: string }) => {
    if (!isChatStreamEventName(event.event) || event.id && seenEventIds.has(event.id)) return
    if (!event.data.trim()) throw new Error('事件正文为空')
    let data: unknown
    try { data = JSON.parse(event.data) } catch (cause) {
      throw Object.assign(new Error('对话事件正文格式无效，请恢复连接'), { cause })
    }
    const parsed = parseChatStreamEvent(event.event, data)
    if (!parsed) return
    handlers.onEvent(parsed)
    // SSE id 只在当前连接去重；重连使用新的集合，消息游标另由所属轮次维护。
    if (event.id) seenEventIds.add(event.id)
    // 消息完成后仍可能有媒体事件，只有 done 才表示本连接结束。
    if (event.event === 'done') sawDone = true
  }
  // 消费完整帧并在 EOF 检查终态，回收连接锁但不改变服务端任务。
  const pump = async () => {
    try {
      while (!controller.signal.aborted) {
        const { done, value } = await reader.read()
        if (done) break
        lastActivity = Date.now()
        for (const event of parser.push(decoder.decode(value, { stream: true }))) emit(event)
      }
      if (!controller.signal.aborted) {
        for (const event of parser.push(decoder.decode())) emit(event)
        for (const event of parser.finish()) emit(event)
        if (!sawDone) handlers.onError?.(new Error('对话完成前连接已中断，请恢复连接'))
      }
    } catch (error) {
      if (!controller.signal.aborted) handlers.onError?.(error instanceof Error ? error : new Error('连接异常'))
    } finally { clearInterval(watchdog); controller.abort(); reader.releaseLock() }
  }
  void pump()
  return detach
}

// 按六字段提交当前动作，仅 Todo 允许继续。受理后由调用方接回卡片所属原轮。
export async function resumeAgentsChatRun(input: import('./museChatProtocol').MuseResumeRequest): Promise<{ accepted: boolean }> {
  const keys = ['session_id', 'run_id', 'action_id', 'card_type', 'action', 'data']
  if (!input || Object.keys(input).length !== keys.length || keys.some(key => !(key in input))
    || ![input.session_id, input.run_id, input.action_id].every(value => typeof value === 'string' && value.trim())
    || !['ask_user', 'todo_list', 'generation_checklist'].includes(input.card_type)
    || (!['submit', 'cancel'].includes(input.action) && !(input.card_type === 'todo_list' && input.action === 'continue'))
    || !input.data || typeof input.data !== 'object' || Array.isArray(input.data)) throw new Error('卡片动作格式无效，请恢复会话后重试')
  const dataKeys = Object.keys(input.data)
  const expected = input.action === 'cancel' || input.card_type === 'todo_list' ? [] : input.card_type === 'ask_user' ? ['answers'] : ['checklist_id', 'version', 'selected_item_ids']
  if (dataKeys.length !== expected.length || dataKeys.some(key => !expected.includes(key))) throw new Error('卡片动作格式无效，请恢复会话后重试')
  const response = await apiFetch('/agent-api/v1/agent/canvas/public/agents/chat/resume', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-Agent-Name': 'muse_canvas', ...getClientPageTraceHeaders() },
    body: JSON.stringify(input),
  })
  return readApiEnvelope<{ accepted: boolean }>(response, '提交确认失败')
}

// 向 BFF 申请 muse_canvas 会话 id；新建聊天标签页时调一次，存为标签页的 sessionKey。
export async function createMuseCanvasSession(): Promise<string> {
  const response = await apiFetch('/agent-api/v1/agent/session', {
    method: 'GET',
    headers: { Accept: 'application/json', 'X-Agent-Name': 'muse_canvas', ...getClientPageTraceHeaders() },
  })
  const data = await readApiEnvelope<{ session_id?: unknown }>(response, `申请会话失败: ${response.status}`)
  const sessionId = typeof data?.session_id === 'string' ? data.session_id.trim() : ''
  if (!sessionId) throw new Error('申请会话失败：响应缺少有效会话标识')
  return sessionId
}
