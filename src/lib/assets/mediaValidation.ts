// 提供场景化媒体规则和整批预检，校验完成前不产生上传请求。
import { createUuid } from '@/lib/uuid'
import { readVideoMetadata } from './videoMetadata'

export type MediaKind = 'image' | 'audio' | 'video'
export type MediaFormat = { extensions: readonly string[]; mimeTypes: readonly string[] }
export type MediaFileRule = { formats: readonly MediaFormat[]; maxSizeBytes?: number }
export type TimedMediaRule = MediaFileRule & { minDurationMs?: number; maxDurationMs?: number }
export type MediaUploadPolicy = {
  mode: 'single' | 'multiple'
  maxCount?: number
  rules: { image?: MediaFileRule; audio?: TimedMediaRule; video?: TimedMediaRule }
}
export type MediaMetadata = { width?: number; height?: number; durationMs?: number; fps?: number }
export type PreparedMediaFile = MediaMetadata & {
  id: string
  file: File
  kind: MediaKind
  fileType: string
}
export type MediaValidationIssue = {
  fileIndex?: number
  fileName?: string
  code: 'count_exceeded' | 'unsupported_format' | 'empty_file' | 'file_too_large' | 'duration_too_short' | 'duration_too_long'
  message: string
}
export type MediaValidationResult = { ok: true; files: PreparedMediaFile[] } | { ok: false; errors: MediaValidationIssue[] }

// 使用标准取消错误，供预检、传输和组件卸载共用。
export function mediaAbortError(): DOMException {
  return new DOMException('已取消上传', 'AbortError')
}

// DOMException 在部分浏览器或测试环境中不继承当前 realm 的 Error，保留其名称与消息。
export function normalizeMediaError(cause: unknown, fallback = '媒体上传失败'): Error {
  if (cause instanceof Error || cause instanceof DOMException) return cause
  return new Error(fallback)
}

// 取消必须终止整个操作，不能被当作某个文件格式错误吞掉。
export function throwIfMediaAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw mediaAbortError()
}

// 检查开发者提供的规则，缺省上限表示不增加相应的前端限制。
export function assertMediaUploadPolicy(policy: MediaUploadPolicy): void {
  if (policy.mode !== 'single' && policy.mode !== 'multiple') throw new Error('上传模式配置无效')
  if (policy.maxCount !== undefined && (!Number.isSafeInteger(policy.maxCount) || policy.maxCount < 1)) throw new Error('上传数量上限必须是正整数')
  if (policy.mode === 'single' && policy.maxCount !== undefined && policy.maxCount !== 1) throw new Error('单个上传模式的数量上限只能为 1')
  const entries = Object.entries(policy.rules) as Array<[MediaKind, TimedMediaRule]>
  if (!entries.some(([, rule]) => Boolean(rule))) throw new Error('请配置至少一种允许上传的媒体类型')
  for (const [kind, rule] of entries) {
    if (!rule) continue
    const invalidFormat = rule.formats.some(format => !format.extensions.length || !format.mimeTypes.length
      || format.extensions.some(ext => !/^[a-z0-9]+$/.test(ext))
      || format.mimeTypes.some(mime => !mime.startsWith(`${kind}/`) || mime.includes('*') || mime !== mime.toLowerCase()))
    if (!rule.formats.length || invalidFormat) {
      throw new Error('上传格式必须配置小写后缀和对应的明确 MIME 类型')
    }
    if (rule.maxSizeBytes !== undefined && (!Number.isSafeInteger(rule.maxSizeBytes) || rule.maxSizeBytes < 1)) throw new Error('文件大小上限必须是正整数字节')
    for (const duration of [rule.minDurationMs, rule.maxDurationMs]) {
      if (duration !== undefined && (!Number.isFinite(duration) || duration < 0)) throw new Error('媒体时长限制必须是非负毫秒数')
    }
    if (rule.minDurationMs !== undefined && rule.maxDurationMs !== undefined && rule.minDurationMs > rule.maxDurationMs) throw new Error('最小时长不能大于最大时长')
  }
}

// 生成文件选择器提示；拖拽和函数调用仍须执行实际预检。
export function getMediaUploadAccept(policy: MediaUploadPolicy): string {
  return [...new Set(Object.values(policy.rules).flatMap(rule => rule?.formats.flatMap(format => [
    ...format.extensions.map(ext => `.${ext}`), ...format.mimeTypes,
  ]) ?? []))].join(',')
}

// 先检查整批数量，失败时不读取媒体元数据；在途数量由当前上传区域提供。
export function validateMediaCount(policy: MediaUploadPolicy, occupiedCount: number, selectedCount: number): MediaValidationIssue | null {
  if (!Number.isSafeInteger(occupiedCount) || occupiedCount < 0) throw new Error('已占用上传数量必须是非负整数')
  const limit = policy.mode === 'single' ? 1 : policy.maxCount
  if (limit === undefined || occupiedCount + selectedCount <= limit) return null
  return { code: 'count_exceeded', message: `最多添加 ${limit} 个文件，当前已添加或正在上传 ${occupiedCount} 个，本次选择 ${selectedCount} 个。本批文件未上传。` }
}

// 按同一场景规则识别媒体；空 MIME 和通用二进制类型按后缀识别，元数据是否可读不影响分类。
export function identifyMedia(file: File, policy: MediaUploadPolicy): { kind: MediaKind; fileType: string; rule: TimedMediaRule } | null {
  const fileType = file.name.includes('.') ? file.name.slice(file.name.lastIndexOf('.') + 1).toLowerCase() : ''
  const mime = file.type.split(';')[0].trim().toLowerCase()
  for (const kind of ['image', 'audio', 'video'] as const) {
    const rule = policy.rules[kind]
    if (rule?.formats.some(format => format.extensions.includes(fileType)
      && (!mime || mime === 'application/octet-stream' || format.mimeTypes.includes(mime)))) return { kind, fileType, rule }
  }
  return null
}

// 并行读取视频，优先用轨道数据，原生元素只补缺失的尺寸与时长，不估算帧率。
async function readUploadVideo(file: File, signal?: AbortSignal, timeoutMs?: number): Promise<MediaMetadata> {
  const controller = new AbortController()
  // 主解析器取得全部可补字段后即可释放原生元素，不必等待浏览器支持对应编码。
  const stopNative = () => controller.abort()
  signal?.addEventListener('abort', stopNative, { once: true })
  const native = readNativeMediaMetadata(file, 'video', controller.signal, timeoutMs)
    .catch((): MediaMetadata => ({}))
  try {
    const primary = await readVideoMetadata(file, signal, timeoutMs)
    throwIfMediaAborted(signal)
    const fallback = primary.width == null || primary.height == null || primary.durationMs == null
      ? await native : undefined
    throwIfMediaAborted(signal)
    const metadata = {
      width: primary.width ?? fallback?.width,
      height: primary.height ?? fallback?.height,
      durationMs: primary.durationMs ?? fallback?.durationMs,
      fps: primary.fps,
    }
    const missing = Object.keys(metadata).filter(key => metadata[key as keyof MediaMetadata] == null)
    if (missing.length) console.warn('[视频预检] VIDEO_METADATA_INCOMPLETE', { missing })
    return metadata
  } finally {
    signal?.removeEventListener('abort', stopNative)
    stopNative()
  }
}

// 预检失败不拦截上传；缺省时沿用各阶段独立时限，调用方主动取消仍向外传播。
export async function readMediaMetadata(file: File, kind: MediaKind, signal?: AbortSignal, timeoutMs?: number): Promise<MediaMetadata> {
  throwIfMediaAborted(signal)
  try {
    return kind === 'video' ? await readUploadVideo(file, signal, timeoutMs)
      : await readNativeMediaMetadata(file, kind, signal, timeoutMs)
  } catch {
    throwIfMediaAborted(signal)
    return {}
  }
}

// 限时读取原生图片、音视频元数据，始终释放监听器、媒体元素和临时地址。
function readNativeMediaMetadata(file: File, kind: MediaKind, signal?: AbortSignal, timeoutMs = 10000): Promise<MediaMetadata> {
  throwIfMediaAborted(signal)
  return new Promise((resolve, reject) => {
    const element = kind === 'image' ? new Image() : document.createElement(kind)
    const objectUrl = URL.createObjectURL(file)
    let settled = false
    // 先移除事件再清空 src，避免清理触发的 error 覆盖实际结果。
    const finish = (metadata?: MediaMetadata, error?: Error) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
      element.removeEventListener('load', onReady)
      element.removeEventListener('loadedmetadata', onReady)
      element.removeEventListener('durationchange', onReady)
      element.removeEventListener('error', onError)
      element.removeAttribute('src')
      if (element instanceof HTMLMediaElement) { element.pause(); element.load() }
      URL.revokeObjectURL(objectUrl)
      if (error) reject(error)
      else resolve(metadata!)
    }
    // 读取成功事件提供的原生数值，零值照常保留；读取失败或无事件超时才由上层按缺失处理。
    const onReady = () => {
      if (element instanceof HTMLImageElement) {
        finish({ width: element.naturalWidth, height: element.naturalHeight })
        return
      }
      if (element instanceof HTMLVideoElement) {
        // 不支持视频轨时可能只读到音频时长，浏览器返回的 0×0 不代表已取得画面尺寸。
        finish({
          width: element.videoWidth || undefined,
          height: element.videoHeight || undefined,
          durationMs: Number.isFinite(element.duration) ? element.duration * 1000 : undefined,
        })
        return
      }
      finish({ durationMs: element.duration * 1000 })
    }
    // 解码失败只结束本次元数据读取，上层继续上传，不以零时长代替未知值。
    const onError = () => finish(undefined, new Error('文件无法读取或浏览器不支持该媒体格式'))
    // 外部取消不归类为格式错误。
    const onAbort = () => finish(undefined, mediaAbortError())
    const timer = setTimeout(() => finish(undefined, new DOMException('读取媒体信息超时', 'TimeoutError')), timeoutMs)
    element.addEventListener(kind === 'image' ? 'load' : 'loadedmetadata', onReady)
    // 视频的 durationchange 可能早于尺寸就绪，等 loadedmetadata 后再读取。
    if (kind === 'audio') element.addEventListener('durationchange', onReady)
    element.addEventListener('error', onError)
    signal?.addEventListener('abort', onAbort, { once: true })
    if (element instanceof HTMLMediaElement) element.preload = 'metadata'
    if (signal?.aborted) onAbort()
    else element.src = objectUrl
  })
}

// 汇总格式、数量、大小和已知时长限制；各场景都尽力采集元数据，缺失不会成为整批错误。
export async function validateMediaBatch(files: readonly File[], options: {
  policy: MediaUploadPolicy
  occupiedCount?: number
  signal?: AbortSignal
}): Promise<MediaValidationResult> {
  const { policy, signal } = options
  assertMediaUploadPolicy(policy)
  throwIfMediaAborted(signal)
  const countError = validateMediaCount(policy, options.occupiedCount ?? 0, files.length)
  if (countError) return { ok: false, errors: [countError] }
  const errors: MediaValidationIssue[] = []
  const prepared: PreparedMediaFile[] = []
  for (const [fileIndex, file] of files.entries()) {
    throwIfMediaAborted(signal)
    const identified = identifyMedia(file, policy)
    const base = { fileIndex, fileName: file.name }
    if (!identified) { errors.push({ ...base, code: 'unsupported_format', message: '当前场景不支持该文件格式或 MIME 与后缀不匹配' }); continue }
    if (file.size <= 0) { errors.push({ ...base, code: 'empty_file', message: '不能上传空文件' }); continue }
    const { kind, fileType, rule } = identified
    if (rule.maxSizeBytes !== undefined && file.size > rule.maxSizeBytes) {
      const label = { image: '图片', video: '视频', audio: '音频' }[kind]
      const limit = rule.maxSizeBytes >= 1024 * 1024 ? `${rule.maxSizeBytes / (1024 * 1024)}M` : `${rule.maxSizeBytes} 字节`
      errors.push({ ...base, code: 'file_too_large', message: `${label}大小不能超过 ${limit}` }); continue
    }
    // 本地元数据仅用于申请上传，不参与回填服务端返回的画布节点。
    const metadata = await readMediaMetadata(file, kind, signal)
    throwIfMediaAborted(signal)
    const duration = metadata.durationMs
    if (duration !== undefined && rule.minDurationMs !== undefined && duration < rule.minDurationMs) {
      errors.push({ ...base, code: 'duration_too_short', message: `时长不能短于 ${rule.minDurationMs / 1000} 秒` }); continue
    }
    if (duration !== undefined && rule.maxDurationMs !== undefined && duration > rule.maxDurationMs) {
      errors.push({ ...base, code: 'duration_too_long', message: `时长不能超过 ${rule.maxDurationMs / 1000} 秒` }); continue
    }
    // 比较实际时长后才在发送接口时取整，防止向下取整放过超限文件。
    prepared.push({ id: createUuid(), file, kind, fileType, ...metadata })
  }
  return errors.length ? { ok: false, errors } : { ok: true, files: prepared }
}
