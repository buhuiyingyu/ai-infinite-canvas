import { submitCanvasJob } from './canvasGeneration'
import { buildDynamicUpstreamReferenceEntries } from '../nodes/function/actionHelpers'
import { convertTaskNode } from '../import/canvasResourceNodes'
// 负责画布图片／视频任务提交与结果恢复，生成参数只读取规范 inputs。
import type { Edge, Node } from '@xyflow/react'
import type { TaskKind, TaskRequestDto, TaskResultDto } from '@/api/types'
import { fetchPublicTaskResult, runPublicTask } from '@/api/tasks'
import { getTaskNodeSchema } from '@/page/canvaspage/nodes/taskNodeSchema'
import { toast } from '@/components/toast'
import { notifyAssetRefresh } from '@/page/assetpage/assetEvents'
import { readCanvasNodeModel, readCanvasNodeParameters } from '../canvasConfigRuntime'
import type { Orientation } from '@/lib/orientation'
import { isRemoteUrl } from '@/page/canvaspage/nodes/taskNode/utils'
import { buildTaskDiagnosticError, resolveTaskErrorDisplay } from './taskErrorClassifier'
import { collectExecutionPrompts, uniquePromptTexts } from './promptAssembly'
import {
    collectNodeReferenceImageUrls,
} from './nodeReferenceInputs'
import {
    appendReferenceAliasSlotPrompt,
    buildReferenceSheetMeta,
    prepareImageReferences,
    resolveImageReferences,
} from './assetReference'
import {
    uploadMergedReferenceSheet,
    type UploadedReferenceSheet
} from './referenceSheet'
import { parseImageEditSizeDimensions } from '@/page/canvaspage/nodes/taskNode/imageEditSize'
import { appendImageEditFocusGuidePrompt } from '@/page/canvaspage/nodes/taskNode/imageEditFocusGuide'
import {
    collectOrderedUpstreamReferenceItems,
    collectPoseReferenceUrlsFromNode,
    extractNodePrimaryAssetReference,
    type OrderedUpstreamReferenceItem,
} from '@/page/canvaspage/nodes/taskNode/upstreamReferences'
import imageViewControlsModule from '@aideaon/image-view-controls'
import type { CanvasMediaInput } from '@/api/canvasGeneration'
import { assertMediaInputIds } from '../canvasReferenceId'
import { matchesMentionRange } from '../chat/museRefs'

const { appendImageViewPrompt } = imageViewControlsModule

type Getter = () => any
type NodeStatusValue = 'idle' | 'queued' | 'running' | 'success' | 'error'

interface RunnerHandlers {
  setNodeStatus: (id: string, status: NodeStatusValue, patch?: Partial<any>) => void
  appendLog: (id: string, line: string) => void
  beginToken: (id: string) => string
  endRunToken: (id: string) => void
  isCanceled: (id: string, runToken?: string | null) => boolean
}

interface RunnerContext extends RunnerHandlers {
  id: string
  state: any
  data: any
  kind: string
  taskKind: TaskKind
  prompt: string
  sampleCount: number
  supportsSamples: boolean
  isImageTask: boolean
  isVideoTask: boolean
  getState: Getter
}

function nowLabel() {
  return new Date().toLocaleTimeString()
}

const DEFAULT_TASK_POLL_TIMEOUT_MS = 600_000
const IMAGE_NODE_KINDS = new Set(['image'])
function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

// 只识别当前注册的视频节点类型。
function isVideoRenderKind(kind: string | null | undefined): boolean {
  return kind === 'video'
}

// 特殊编辑任务也只消费有明确入线的节点绑定，不从合并后的提示词搜索资产 ID。
function collectBoundReferenceUrls({ id, data, state }: RunnerContext): string[] {
  const refs: CanvasMediaInput[] = data.inputs?.media_inputs ?? []
  assertMediaInputIds(refs)
  const prompt = data.inputs?.prompt ?? data.prompt ?? ''
  const upstream = new Set(state.edges.filter((edge: Edge) => edge.target === id).map((edge: Edge) => edge.source))
  const nodes = new Map<string, Node>(state.nodes.map((node: Node) => [node.id, node]))
  const urls: string[] = []
  for (const ref of refs) {
    const source = nodes.get(ref.id)
    if (!source) throw new Error('参考素材对应节点不存在')
    if (!upstream.has(ref.id)) throw new Error('参考素材缺少对应入线')
    if (source.data.kind !== ref.type) throw new Error('参考素材类型与上游节点不一致')
    // 视频封面已由有序入线收集，不能再把音视频原片作为图片提交。
    if (ref.type !== 'image' && ref.type !== 'entity') continue
    if (!ref.range?.some(pair => matchesMentionRange(prompt, ref.name, pair))) continue
    const url = extractNodePrimaryAssetReference(source)?.url
    if (url) urls.push(url)
  }
  return urls
}

function readNodeRunToken(getState: Getter, id: string): string | null {
  const s = getState()
  const nodes = (s?.nodes || []) as any[]
  const node = nodes.find((n) => n?.id === id)
  const token = (node?.data as any)?.runToken
  if (typeof token !== 'string') return null
  const trimmed = token.trim()
  return trimmed ? trimmed : null
}

function isRunTokenActive(getState: Getter, id: string, runToken: string): boolean {
  if (!runToken) return true
  return readNodeRunToken(getState, id) === runToken
}

const TASK_LOG_REQUEST_MAX_CHARS = 12000

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function looksLikeBase64DataUrl(value: string): boolean {
  return /^data:[a-z0-9.+-]+\/[a-z0-9.+-]+;base64,/i.test(value.trim())
}

function looksLikeBareBase64(value: string): boolean {
  const compact = value.replace(/\s+/g, '')
  if (!compact || compact.length < 256) return false
  if (compact.length % 4 !== 0) return false
  return /^[a-z0-9+/=]+$/i.test(compact)
}

// 远程任务的日志和请求都忽略没有上传地址的参考板。
function buildReferenceSheetLogMeta(sheet: UploadedReferenceSheet | null | undefined) {
  return sheet?.url ? buildReferenceSheetMeta(sheet) : undefined
}

function sanitizeTaskLogValue(value: unknown): unknown {
  const seen = new WeakSet<object>()

  const walk = (input: unknown): unknown => {
    if (input === null || input === undefined) return input
    if (typeof input === 'string') {
      const trimmed = input.trim()
      if (looksLikeBase64DataUrl(trimmed)) {
        return `[stripped-data-url len=${trimmed.length}]`
      }
      if (looksLikeBareBase64(trimmed)) {
        return `[stripped-base64 len=${trimmed.replace(/\s+/g, '').length}]`
      }
      return input
    }
    if (typeof input !== 'object') return input
    if (seen.has(input)) return '[Circular]'
    seen.add(input)
    if (Array.isArray(input)) return input.map((item) => walk(item))
    if (!isPlainRecord(input)) return input

    const out: Record<string, unknown> = {}
    for (const [key, child] of Object.entries(input)) {
      if (typeof child === 'string' && looksLikeBase64DataUrl(child)) {
        out[key] = `[stripped-data-url len=${child.trim().length}]`
        continue
      }
      if (typeof child === 'string' && looksLikeBareBase64(child)) {
        out[key] = `[stripped-base64 len=${child.replace(/\s+/g, '').length}]`
        continue
      }
      out[key] = walk(child)
    }
    return out
  }

  return walk(value)
}

function formatTaskLogJson(value: unknown): string {
  const text = JSON.stringify(sanitizeTaskLogValue(value), null, 2)
  if (typeof text !== 'string' || !text.trim()) return 'null'
  if (text.length <= TASK_LOG_REQUEST_MAX_CHARS) return text
  return `${text.slice(0, TASK_LOG_REQUEST_MAX_CHARS)}\n…[truncated]`
}

// 记录实际任务输入或服务端请求摘要，不添加前端供应商标签。
function appendRequestPayloadLog(input: {
  appendLog: RunnerHandlers['appendLog']
  nodeId: string
  result: TaskResultDto
  fallbackRequest?: TaskRequestDto
}): void {
  const raw = isPlainRecord(input.result.raw) ? input.result.raw : null
  const upstreamRequest = raw && 'request' in raw ? raw.request : undefined

  if (typeof upstreamRequest !== 'undefined') {
    input.appendLog(
      input.nodeId,
      `[${nowLabel()}] 上游请求体:\n${formatTaskLogJson(upstreamRequest)}`,
    )
    return
  }

  if (input.fallbackRequest) {
    input.appendLog(
      input.nodeId,
      `[${nowLabel()}] 请求体:\n${formatTaskLogJson({ request: input.fallbackRequest })}`,
    )
  }
}

async function runAutoTask(request: TaskRequestDto): Promise<TaskResultDto> {
  const res = await runPublicTask({ request })
  return res.result
}

async function fetchTaskResult(
  taskId: string,
  taskKind?: TaskKind,
  prompt?: string | null,
): Promise<TaskResultDto> {
  const res = await fetchPublicTaskResult({
    taskId: taskId.trim(),
    ...(taskKind ? { taskKind } : {}),
    ...(typeof prompt === 'string' ? { prompt } : {}),
  })
  return res.result
}

// 沿用排好的媒体顺序，并追加第一张图片节点上保存的姿态参考。
function collectReferenceImages(nodes: Node[], orderedItems: OrderedUpstreamReferenceItem[]): string[] {
  const collected = orderedItems.flatMap(item => item.referenceUrl ? [item.referenceUrl] : [])
  const firstImage = orderedItems.find((item) => item.sourceKind === 'image')
  if (firstImage) {
    const node = nodes.find((item) => item.id === firstImage.sourceNodeId)
    collected.push(...collectPoseReferenceUrlsFromNode(node))
  }
  return Array.from(new Set(collected)).filter((url) => isRemoteUrl(url))
}

// 汇集任务输入和控制句柄，图片与视频各自在准备请求时读取模型。
function buildRunnerContext(id: string, get: Getter): RunnerContext | null {
  const state = get()
  const nodes = (state.nodes || []) as Node[]
  const node = nodes.find((n: Node) => n.id === id)
  if (!node) return null

  const data: any = node.data || {}
  const kind = getTaskNodeSchema(typeof data.kind === 'string' ? data.kind : null).kind
  if (kind === 'text') return null
  const taskKind = resolveTaskKind(kind)
  const prompt = buildPromptFromState(kind, data, state, id)
  const { sampleCount, supportsSamples, isImageTask, isVideoTask } =
    computeSampleMeta(kind, data)
  const handlers: RunnerHandlers = {
    setNodeStatus: state.setNodeStatus as RunnerHandlers['setNodeStatus'],
    appendLog: state.appendLog as RunnerHandlers['appendLog'],
    beginToken: state.beginRunToken as RunnerHandlers['beginToken'],
    endRunToken: state.endRunToken as RunnerHandlers['endRunToken'],
    isCanceled: state.isCanceled as RunnerHandlers['isCanceled'],
  }

  return {
    id,
    state,
    data,
    kind,
    taskKind,
    prompt,
    sampleCount,
    supportsSamples,
    isImageTask,
    isVideoTask,
    getState: get,
    ...handlers,
  }
}

function resolveTaskKind(kind: string): TaskKind {
  if (IMAGE_NODE_KINDS.has(kind)) return 'text_to_image'
  if (isVideoRenderKind(kind)) return 'image_to_video'
  throw new Error(`当前节点不支持远程执行：${kind}`)
}

// 编辑任务共用正文收集规则，视频保留首帧约束，图片在拼接后追加镜头和灯光控制。
function buildPromptFromState(
  kind: string,
  data: Record<string, unknown>,
  state: { nodes: Node[]; edges?: Edge[] },
  id: string,
): string {
  const video = isVideoRenderKind(kind)
  const hasPrompt = video || Object.prototype.hasOwnProperty.call(data, 'prompt')
  const ownPrompt = hasPrompt && typeof data.prompt === 'string' ? data.prompt : ''
  const prompts = collectExecutionPrompts(kind, ownPrompt, state.nodes, state.edges || [], id)
  if (video) {
    const firstFrameUrl =
      (typeof data.firstFrameUrl === 'string' && data.firstFrameUrl.trim()) ||
      (typeof data.veoFirstFrameUrl === 'string' && data.veoFirstFrameUrl.trim()) ||
      ''
    return optimizePromptForVideo({
      prompt: prompts.join('\n\n'),
      firstFrameUrl,
    })
  }

  const basePrompt = prompts.length ? prompts.join('\n') : ((data.label as string) || '')
  return appendImageViewPrompt(basePrompt, {
    cameraControl: data.imageCameraControl,
    lightingRig: data.imageLightingRig,
  })
}

// 去除拼图指令和重复行，按镜头脚本或普通描述生成视频提示词。
function optimizePromptForVideo(input: {
  prompt: string
  firstFrameUrl?: string
}): string {
  const raw = String(input.prompt || '').replace(/\r\n/g, '\n')
  if (!raw.trim()) return ''

  const removeLinePatterns = [
    /可裁切/i,
    /网格图/i,
    /4格|四宫格|9格|九宫格/i,
    /referenceImages/i,
    /当前镜头[:：]?$/i,
    /^\[[^\]]+\]$/,
  ]
  const lines = raw
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((line) => !removeLinePatterns.some((re) => re.test(line)))

  const dedupedLines = uniquePromptTexts(lines)

  const chapterLine = dedupedLines.find((line) => /^章节[:：]/.test(line)) || ''
  const titleLine = dedupedLines.find((line) => /^标题[:：]/.test(line)) || ''
  const shotLines = dedupedLines.filter((line) => /^镜头\s*\d+\s*[:：]/.test(line))
  const styleGoalLine =
    input.firstFrameUrl
      ? '目标：使用图中画风，让视频自然运动起来；保持主体、光线与美术风格连续，不切换写实/非写实体系。'
      : ''

  if (shotLines.length > 0) {
    const intro = [
      chapterLine,
      titleLine,
      styleGoalLine,
      '任务：将以下镜头生成一条连续视频，镜头间自然衔接，保持主体、光线连续。',
      input.firstFrameUrl
        ? '已提供首帧图：必须从首帧构图起步，镜头1与首帧严格承接，再推进后续镜头。'
        : '',
      '要求：避免重复镜头文案，不要生成拼贴画面。',
    ].filter(Boolean)
    return [...intro, ...shotLines.slice(0, 12)].join('\n')
  }

  const collapsedBody = dedupedLines.join('\n')
  const collapsed = [styleGoalLine, collapsedBody].filter(Boolean).join('\n')
  return collapsed.length > 2200 ? collapsed.slice(0, 2200) : collapsed
}

function computeSampleMeta(kind: string, data: any) {
  const isImageTask = IMAGE_NODE_KINDS.has(kind)
  const isVideoTask = isVideoRenderKind(kind)
  const rawSampleCount = typeof data.sampleCount === 'number' ? data.sampleCount : 1
  const supportsSamples = isImageTask || isVideoTask
  const sampleCount = supportsSamples
    ? Math.max(1, Math.min(5, Math.floor(rawSampleCount || 1)))
    : 1

  return { sampleCount, supportsSamples, isImageTask, isVideoTask }
}

function ensurePrompt(ctx: RunnerContext): boolean {
  if (ctx.prompt.trim()) return true
  ctx.appendLog(ctx.id, `[${nowLabel()}] 缺少提示词，已终止`)
  ctx.setNodeStatus(ctx.id, 'error', {
    lastError: '缺少提示词',
    taskId: '',
    imageTaskId: '',
    videoTaskId: '',
  })
  return false
}

function beginQueuedRun(ctx: RunnerContext) {
  const rawSetNodeStatus = ctx.setNodeStatus
  const rawAppendLog = ctx.appendLog
  const rawIsCanceled = ctx.isCanceled

  const runToken = ctx.beginToken(ctx.id)

  ctx.setNodeStatus = (id, status, patch) => {
    if (!isRunTokenActive(ctx.getState, id, runToken)) return
    rawSetNodeStatus(id, status, patch)
  }
  ctx.appendLog = (id, line) => {
    if (!isRunTokenActive(ctx.getState, id, runToken)) return
    rawAppendLog(id, line)
  }
  ctx.isCanceled = (id) => rawIsCanceled(id, runToken)

  const priorStatus = typeof (ctx.data as any)?.status === 'string' ? String((ctx.data as any).status) : ''
  const shouldClearStaleTaskIds = priorStatus !== 'running' && priorStatus !== 'queued'
  ctx.setNodeStatus(ctx.id, 'queued', {
    ...(shouldClearStaleTaskIds ? { taskId: '', imageTaskId: '', videoTaskId: '' } : {}),
  })
  ctx.appendLog(
    ctx.id,
    `[${nowLabel()}] queued (AI, ${ctx.taskKind}${
      ctx.supportsSamples && ctx.sampleCount > 1 ? `, x${ctx.sampleCount}` : ''
    })`,
  )
}

// 按当前节点配置提交真实图片或视频任务，执行失败保留服务端错误和运行状态。
// 普通节点统一提交 Job 并等待查询终态；旧图片编辑输入映射尚待现行协议确认。
export async function runNodeRemote(id: string, get: Getter) {
  const current = get().nodes.find((node: Node) => node.id === id)
  const data = current?.data
  const usesEditorReferences = data?.taskKind === 'image_edit' || data?.poseStickmanUrl || data?.poseMaskUrl
    || (Array.isArray(data?.poseReferenceImages) && data.poseReferenceImages.length > 0)
  if (!usesEditorReferences && (data?.kind === 'text' || data?.kind === 'image' || data?.kind === 'video')) {
    await submitCanvasJob(data.kind, id, undefined, { waitForCompletion: true })
    return
  }

  let ctx: RunnerContext | null = null
  try {
    ctx = buildRunnerContext(id, get)
  } catch (error: unknown) {
    const state = get()
    const message =
      error instanceof Error && error.message
        ? error.message
        : '初始化节点任务失败'
    state.setNodeStatus?.(id, 'error', { lastError: message })
    state.appendLog?.(id, `[${nowLabel()}] error: ${message}`)
    if (!state.isCanceled?.(id)) {
      toast(message, 'error')
    }
    return
  }
  if (!ctx) return
  if (!ensurePrompt(ctx)) return


  beginQueuedRun(ctx)

  if (ctx.isVideoTask) {
    await runVideoTask(ctx)
    return
  }

  await runImageTask(ctx)
}

// 准备视频任务实际使用的输入，外层参数和 modelParameters 共用本轮参数快照。
type PreparedVideoTaskInput = {
  prompt: string
  model: string
  parameters: ReturnType<typeof readCanvasNodeParameters>
  orientation: Orientation | undefined
  returnLastFrame: boolean | undefined
  referenceImages: string[]
}

// 汇集真实引用并读取模型原始参数，自动比例不得按方向或历史规格改写。
async function prepareVideoTaskInput(ctx: RunnerContext): Promise<PreparedVideoTaskInput> {
  const { id, data, state, prompt, appendLog } = ctx
  const orientation = data.inputs.orientation as Orientation | undefined
  const parameters = readCanvasNodeParameters(data)
  const model = readCanvasNodeModel(data).trim()
  const returnLastFrame = data.inputs.returnLastFrame as boolean | undefined
  const finalPrompt = String(prompt || '').trim()
  const nodes: Node[] = Array.isArray(state.nodes) ? state.nodes : []
  const edges: Edge[] = Array.isArray(state.edges) ? state.edges : []
  const orderedItems = collectOrderedUpstreamReferenceItems(nodes, edges, id)
  const referenceImages = Array.from(
    new Set([
      ...collectNodeReferenceImageUrls(data, 8),
      ...collectReferenceImages(nodes, orderedItems)
        .map((u) => String(u || '').trim())
        .filter(Boolean),
      ...collectBoundReferenceUrls(ctx),
    ]),
  ).slice(0, 8)
  if (referenceImages.length) {
    appendLog(id, `[${nowLabel()}] 已收集参考图 ${referenceImages.length} 张`)
  }
  return { prompt: finalPrompt, model, parameters, orientation, returnLastFrame, referenceImages }
}

function isTaskRunningSnapshot(snapshot: TaskResultDto): boolean {
  return snapshot.status === 'running' || snapshot.status === 'queued'
}

// 从服务端任务结果中提取错误，缺失时使用通用视频失败提示。
function resolveGenericVideoFailureMessage(snapshot: TaskResultDto): string {
  return (
    (typeof (snapshot.raw as any)?.failureReason === 'string' && (snapshot.raw as any).failureReason.trim()) ||
    (typeof (snapshot.raw as any)?.response?.error === 'string' && (snapshot.raw as any).response.error.trim()) ||
    (typeof (snapshot.raw as any)?.response?.message === 'string' && (snapshot.raw as any).response.message.trim()) ||
    (typeof (snapshot.raw as any)?.error === 'string' && (snapshot.raw as any).error.trim()) ||
    (typeof (snapshot.raw as any)?.message === 'string' && (snapshot.raw as any).message.trim()) ||
    '视频任务失败'
  )
}

// 视频完成后按回执素材 ID 转换完整节点，回写前仍需确认本轮未取消。
async function finalizeGenericVideoSuccess(ctx: RunnerContext, snapshot: TaskResultDto) {
  const { id, setNodeStatus, appendLog, isCanceled } = ctx
  const ids = snapshot.assets.filter(asset => asset.type === 'video').map(asset => asset.assetId)
  try {
    const node = await convertTaskNode('video', ids, id)
    if (isCanceled(id)) return
    ctx.getState().replaceNodeFromServer(node)
  } catch (error) {
    if (isCanceled(id)) return
    const message = error instanceof Error ? error.message : '生成结果转换失败'
    setNodeStatus(id, 'error', { lastError: message })
    appendLog(id, message)
    return
  }
  appendLog(id, `[${nowLabel()}] 视频生成完成。`)
  if (snapshot.assets && snapshot.assets.length && !isCanceled(id)) notifyAssetRefresh()
}

// 组装视频请求。保留现有字段和缺省规则，参考图按准备阶段的顺序直接提交。
function buildVeoTaskExtras(ctx: RunnerContext, input: PreparedVideoTaskInput): Record<string, unknown> {
  const { parameters, returnLastFrame, orientation } = input
  const resolution = parameters.resolution as string | null | undefined
  const extras: Record<string, unknown> = {
    nodeKind: ctx.kind,
    nodeId: ctx.id,
    modelAlias: input.model,
    aspectRatio: parameters.aspect_ratio,
    awaitResult: false,
  }
  if (returnLastFrame !== undefined) extras.returnLastFrame = returnLastFrame
  if (resolution && resolution.trim()) extras.resolution = resolution.trim()
  extras.referenceImages = input.referenceImages
  // 数值 -1 代表智能时长，仍需透传。自动比例下由服务端判断方向。
  if (parameters.duration_seconds !== undefined) extras.durationSeconds = parameters.duration_seconds
  if (parameters.aspect_ratio !== 'adaptive' && orientation !== undefined) extras.orientation = orientation
  extras.modelParameters = parameters
  return extras
}

// 任务身份只取当前协议的 id，不从供应商原始响应猜测另一个任务标识。
function resolvePendingTaskIdFromResult(res: TaskResultDto): string | null {
  return res.id.trim() || null
}

// 在任务身份或结果写入画布后触发保存，失败由自动保存状态处理。
function trySilentSaveProject() {
  if (typeof window !== 'undefined' && typeof (window as any).silentSaveProject === 'function') {
    try {
      void (window as any).silentSaveProject().catch(() => undefined)
    } catch {
      // ignore save errors here
    }
  }
}

// 按视频任务 ID 轮询状态，在取消、超时或终态时停止等待。
async function pollGenericVideoResultClient(ctx: RunnerContext, options: {
  taskId: string
  prompt: string
}) {
  const { id, setNodeStatus, appendLog, isCanceled } = ctx
  const pollIntervalMs = 3000
  const pollTimeoutMs = 600_000
  const startedAt = Date.now()

  while (Date.now() - startedAt < pollTimeoutMs) {
    if (isCanceled(id)) {
      setNodeStatus(id, 'error', { lastError: '任务已取消' })
      appendLog(id, `[${nowLabel()}] 已取消视频任务`)
      return
    }

    let snapshot: TaskResultDto
    try {
      snapshot = await fetchTaskResult(options.taskId, 'image_to_video', options.prompt)
    } catch (error: unknown) {
      const message = error instanceof Error && error.message ? error.message : '查询视频任务进度失败'
      appendLog(id, `[${nowLabel()}] error: ${message}`)
      await sleep(pollIntervalMs)
      continue
    }

    if (isTaskRunningSnapshot(snapshot)) {
      setNodeStatus(id, snapshot.status === 'queued' ? 'queued' : 'running', { videoTaskId: options.taskId })
      await sleep(pollIntervalMs)
      continue
    }

    if (snapshot.status === 'failed') {
      const msg = resolveGenericVideoFailureMessage(snapshot)
      setNodeStatus(id, 'error', { lastError: msg })
      appendLog(id, `[${nowLabel()}] error: ${msg}`)
      return
    }

    await finalizeGenericVideoSuccess(ctx, snapshot)
    return
  }

  const timeoutMsg = '视频任务查询超时，请稍后在控制台确认结果'
  setNodeStatus(id, 'error', { lastError: timeoutMsg })
  appendLog(id, `[${nowLabel()}] error: ${timeoutMsg}`)
}

// 参考图准备、任务提交和轮询共用一次错误处理与令牌收尾。
async function runVideoTask(ctx: RunnerContext) {
  const { id, kind, setNodeStatus, appendLog, endRunToken } = ctx
  try {
    const options = await prepareVideoTaskInput(ctx)
    if (!options.referenceImages.length) {
      throw new Error('视频生成需要至少一张真实参考图 URL，请先连接/上传/生成参考图')
    }
    appendLog(id, `[${nowLabel()}] 视频参考图已注入 ${options.referenceImages.length} 张`)
    setNodeStatus(id, 'running')
    appendLog(id, `[${nowLabel()}] 调用自动路由视频模型 ${options.model}…`)

    const request: TaskRequestDto = {
      kind: 'image_to_video',
      prompt: options.prompt,
      extras: buildVeoTaskExtras(ctx, options),
    }
    const res = await runAutoTask(request)
    appendRequestPayloadLog({
      appendLog,
      nodeId: id,
      result: res,
      fallbackRequest: request,
    })

    const pendingTaskId = resolvePendingTaskIdFromResult(res)
    if (res.status === 'queued' || res.status === 'running') {
      if (!pendingTaskId) {
        throw new Error('视频任务创建失败：未返回任务 ID')
      }

      setNodeStatus(id, res.status === 'queued' ? 'queued' : 'running', {
        videoTaskId: pendingTaskId,
        lastResult: {
          id: pendingTaskId,
          at: Date.now(),
          kind,
          preview: { type: 'text', value: `已创建视频任务（ID: ${pendingTaskId}）` },
        },
      })
      trySilentSaveProject()
      await pollGenericVideoResultClient(ctx, {
        taskId: pendingTaskId,
        prompt: options.prompt,
      })
      return
    }

    await finalizeGenericVideoSuccess(ctx, res)
  } catch (error: unknown) {
    const message = error instanceof Error && error.message ? error.message : '视频任务执行失败'
    setNodeStatus(id, 'error', { lastError: message })
    appendLog(id, `[${nowLabel()}] error: ${message}`)
  } finally {
    endRunToken(id)
  }
}

// 执行图片任务并回写完整目标节点；参考板上传失败停止提交，结果节点身份不符停止回写。
async function runImageTask(ctx: RunnerContext) {
  const {
    id,
    data,
    taskKind,
    sampleCount,
    setNodeStatus,
    appendLog,
    isCanceled,
    isImageTask,
    kind,
    prompt,
    state,
  } = ctx

  try {
    const selectedModel = readCanvasNodeModel(data)
    const focusGuideUrl =
      typeof (data as any)?.poseMaskUrl === 'string' && (data as any)?.poseMaskUrl.trim()
        ? (data as any).poseMaskUrl.trim()
        : null
    const systemPromptOpt =
      (data as any)?.showSystemPrompt && typeof (data as any)?.systemPrompt === 'string'
        ? (data as any).systemPrompt
        : undefined
    const selfPoseRefs = isImageTask
      ? (
          Array.isArray((data as any)?.poseReferenceImages)
            ? ((data as any).poseReferenceImages as unknown[])
                .map((x) => String(x || '').trim())
                .filter(Boolean)
            : []
        )
      : []
    const selfStickmanRef =
      isImageTask && typeof (data as any)?.poseStickmanUrl === 'string' && (data as any).poseStickmanUrl.trim()
        ? String((data as any).poseStickmanUrl).trim()
        : ''
    // 任务地址和素材标识使用同一组已排序的上游结果，避免重复遍历入线。
    const orderedItems = collectOrderedUpstreamReferenceItems(state.nodes, state.edges, id)
    const referenceImagesRaw = isImageTask
      ? [
          ...selfPoseRefs,
          ...(selfStickmanRef ? [selfStickmanRef] : []),
          ...collectNodeReferenceImageUrls(data, 3),
          ...collectReferenceImages(state.nodes, orderedItems),
          ...collectBoundReferenceUrls(ctx),
        ]
      : []
    // 局部编辑需给引导图留最后一个位置，其余地址按首次出现顺序截取。
    const prioritized = new Set<string>()
    const baseReferenceLimit = focusGuideUrl ? 2 : 3
    for (const url of referenceImagesRaw) {
      if (typeof url !== 'string' || !url.trim() || url === focusGuideUrl) continue
      prioritized.add(url)
      if (prioritized.size >= baseReferenceLimit) break
    }
    if (focusGuideUrl) prioritized.add(focusGuideUrl)
    const prepared = prepareImageReferences({
      assetInputs: data.assetInputs,
      dynamicEntries: buildDynamicUpstreamReferenceEntries(state.nodes, orderedItems),
      referenceImages: [...prioritized],
    })
    if (isImageTask && focusGuideUrl && prepared.referenceImages.length) {
      appendLog(id, `[${nowLabel()}] 已注入局部编辑区域引导图，模型仅允许修改高亮区域`)
    }
    const wantsImageEdit = isImageTask && prepared.referenceImages.length > 0
    const effectiveTaskKind: TaskKind = wantsImageEdit ? 'image_edit' : taskKind
    // 上传失败直接交给本轮任务的错误处理，不能改用未合成的素材提交。
    const referenceSheet = isImageTask && prepared.sheetEntries
      ? await uploadMergedReferenceSheet({ id, entries: prepared.sheetEntries })
      : null
    const { referenceImages, assetInputs: runtimeReferenceAssetInputs } = resolveImageReferences(prepared, referenceSheet)
    if (referenceSheet) {
      appendLog(id, `[${nowLabel()}] 参考资产超过 2 张，已自动合成带 id 标记的拼图参考板`)
    }
    const parameters = readCanvasNodeParameters(data)
    const aspectRatio = typeof parameters.aspect_ratio === 'string' ? parameters.aspect_ratio : undefined
    const imageResolutionSetting = typeof parameters.resolution === 'string' ? parameters.resolution : undefined
    const imageEditSizeSetting =
      effectiveTaskKind === 'image_edit' && typeof (data as any)?.imageEditSize === 'string' && (data as any).imageEditSize.trim()
        ? (data as any).imageEditSize.trim()
        : undefined
    const imageEditDimensions = imageEditSizeSetting
      ? parseImageEditSizeDimensions(imageEditSizeSetting)
      : null

    const generatedImageIds: Array<string | null | undefined> = []
    let lastRes: any = null

    const promptForModel =
      isImageTask && systemPromptOpt
        ? `${systemPromptOpt}\n\n${prompt}`
        : prompt
    const promptWithAliasSlotBinding = appendReferenceAliasSlotPrompt({
      prompt: promptForModel,
      assetInputs: runtimeReferenceAssetInputs,
      referenceImages,
      enabled: wantsImageEdit && !referenceSheet,
    })
    const effectivePromptForModel = appendImageEditFocusGuidePrompt(
      promptWithAliasSlotBinding,
      Boolean(focusGuideUrl),
    )

    for (let i = 0; i < sampleCount; i++) {
      if (isCanceled(id)) {
        setNodeStatus(id, 'error', { lastError: '任务已取消' })
        appendLog(id, `[${nowLabel()}] 已取消`)
        return
      }

      setNodeStatus(id, 'running')
      const modelType = effectiveTaskKind === 'image_edit' ? '图像编辑' : '图像'
      appendLog(
        id,
        `[${nowLabel()}] 调用 ${modelType}模型 ${sampleCount > 1 ? `(${i + 1}/${sampleCount})` : ''}…`,
      )

      const imageRequest: TaskRequestDto = {
            kind: effectiveTaskKind,
            prompt: effectivePromptForModel,
            ...(imageEditDimensions ? imageEditDimensions : {}),
            extras: {
              nodeKind: kind,
              nodeId: id,
              modelKey: selectedModel,
              aspectRatio,
              ...(imageEditSizeSetting
                ? {
                    size: imageEditSizeSetting,
                    resolution: imageEditSizeSetting,
                    image_size: imageEditSizeSetting,
                  }
                : {}),
              ...(imageResolutionSetting ? { imageResolution: imageResolutionSetting, resolution: imageResolutionSetting } : {}),
              ...(wantsImageEdit ? { referenceImages } : {}),
              ...(runtimeReferenceAssetInputs.length ? { assetInputs: runtimeReferenceAssetInputs } : {}),
              ...(referenceSheet ? { referenceSheet: buildReferenceSheetLogMeta(referenceSheet) } : {}),
              ...(systemPromptOpt ? { systemPrompt: systemPromptOpt } : {}),
              modelParameters: parameters,
            },
          }
      let res = await runAutoTask(imageRequest)

      if (isImageTask) {
        appendRequestPayloadLog({
          appendLog,
          nodeId: id,
          result: res,
          fallbackRequest: imageRequest,
        })
      }

      if (isImageTask && (res.status === 'queued' || res.status === 'running')) {
        const taskId = typeof res.id === 'string' ? res.id.trim() : String(res.id || '').trim()
        if (!taskId) {
          throw new Error('图像任务创建失败：未返回任务 ID')
        }
        setNodeStatus(id, 'running', {
          taskId,
          imageTaskId: taskId,
          imageTaskKind: effectiveTaskKind,
          lastResult: {
            id: taskId,
            at: Date.now(),
            kind,
            preview: { type: 'text', value: `已创建图像任务（ID: ${taskId}）` },
          },
        })
        appendLog(id, `[${nowLabel()}] 已创建图像任务（ID: ${taskId}），开始轮询进度…`)

        trySilentSaveProject()

        const pollIntervalMs = 2500
        const pollTimeoutMs = DEFAULT_TASK_POLL_TIMEOUT_MS
        const startedAt = Date.now()

        while (Date.now() - startedAt < pollTimeoutMs) {
          if (isCanceled(id)) {
            setNodeStatus(id, 'error', { lastError: '任务已取消' })
            appendLog(id, `[${nowLabel()}] 已取消图像任务`)
            return
          }

          let snapshot: TaskResultDto
          try {
            snapshot = await fetchTaskResult(taskId, effectiveTaskKind, effectivePromptForModel)
          } catch (err: any) {
            const msg = err?.message || '查询图像任务进度失败'
            appendLog(id, `[${nowLabel()}] error: ${msg}`)
            await sleep(pollIntervalMs)
            continue
          }

          if (snapshot.status === 'queued' || snapshot.status === 'running') {
            setNodeStatus(id, snapshot.status === 'queued' ? 'queued' : 'running', { taskId, imageTaskId: taskId })
            await sleep(pollIntervalMs)
            continue
          }

          if (snapshot.status === 'failed') {
            const msg =
              (snapshot.raw && ((snapshot.raw as any)?.failureReason as string | undefined)) ||
              (snapshot.raw && ((snapshot.raw as any)?.response?.error as string | undefined)) ||
              (snapshot.raw && ((snapshot.raw as any)?.response?.message as string | undefined)) ||
              '图像任务失败'
            throw new Error(msg)
          }

          // succeeded
          res = snapshot
          break
        }

        if (res.status === 'queued' || res.status === 'running') {
          throw new Error('图像任务轮询超时，服务端任务可能仍在继续，请稍后在历史或资产中确认结果')
        }
      }

      lastRes = res

      if (res.status === 'failed') {
        const rawResponse = res.raw?.response || res.raw
        throw new Error(rawResponse?.failureReason || rawResponse?.failure_reason || rawResponse?.error_message || rawResponse?.message || '图像任务失败')
      }

      generatedImageIds.push(...res.assets.filter(asset => asset.type === 'image').map(asset => asset.assetId))

      if (isCanceled(id)) {
        setNodeStatus(id, 'error', { lastError: '任务已取消' })
        appendLog(id, `[${nowLabel()}] 已取消`)
        return
      }
    }

    const res = lastRes
    const node = await convertTaskNode('image', generatedImageIds, id)
    if (isCanceled(id)) return
    ctx.getState().replaceNodeFromServer(node)
    if (res?.assets && res.assets.length) {
      if (!isCanceled(id)) notifyAssetRefresh()
    }

    appendLog(id, `[${nowLabel()}] 图像模型调用成功`)
  } catch (err: unknown) {
    const diagnosticError = buildTaskDiagnosticError(err, '图像模型调用失败')
    const { enhancedMsg } = resolveTaskErrorDisplay(err, '图像模型调用失败')
    const httpStatus = typeof diagnosticError.status === 'number' ? diagnosticError.status : null

    if (!isCanceled(id)) toast(enhancedMsg, 'error')

    setNodeStatus(id, 'error', {
      lastError: diagnosticError,
      httpStatus,
      isQuotaExceeded: false,
    })
    appendLog(id, `[${nowLabel()}] error: ${enhancedMsg}`)
  } finally {
    // 取消、失败和成功统一在此收尾，提前返回也只执行一次。
    ctx.endRunToken(id)
  }
}
