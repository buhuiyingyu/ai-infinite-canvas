// 管理视频元数据解析 Worker 的生命周期，将本地解析字段适配为上传预检数据。
import type { MediaInfoResult, VideoTrack } from 'mediainfo.js'
import wasmUrl from 'mediainfo.js/MediaInfoModule.wasm?url'
import type { MediaMetadata } from './mediaValidation'

// 只共享站内解析器资源，不缓存用户文件或解析结果。失败后允许下一次读取重新下载。
let sharedWasm: { data: Promise<Blob>; controller: AbortController; users: number; loaded: boolean } | undefined

// 首次网络失败允许重试一次，两次请求受同一初始化期限约束。
async function downloadWasm(signal: AbortSignal): Promise<Blob> {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(wasmUrl, { signal })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const blob = await response.blob()
      if (!blob.size || blob.type.startsWith('text/')) throw new Error('解析器资源内容异常')
      // 兼容旧缓存的 octet-stream，避免 MediaInfo 流式编译失败后再次从服务器下载。
      return blob.type === 'application/wasm' ? blob : blob.slice(0, blob.size, 'application/wasm')
    } catch (error) {
      if (signal.aborted || attempt > 0) throw error
    }
  }
}

// 并发预检共用同一次下载，只有最后一个等待者退出时才能中止尚未完成的请求。
function acquireWasm() {
  if (!sharedWasm) {
    const controller = new AbortController()
    const resource = { data: downloadWasm(controller.signal), controller, users: 0, loaded: false }
    sharedWasm = resource
    resource.data.then(() => { resource.loaded = true }, () => {
      if (sharedWasm === resource) sharedWasm = undefined
    })
  }
  const resource = sharedWasm
  resource.users++
  return {
    data: resource.data,
    // 无效二进制不能留在页面缓存中；已开始的其他文件仍由各自的 Worker 处理。
    release(invalid: boolean) {
      resource.users--
      if (invalid || (!resource.loaded && resource.users === 0)) {
        if (sharedWasm === resource) sharedWasm = undefined
        if (!resource.loaded) resource.controller.abort()
      }
    },
  }
}

// 视频仍取默认轨道或首轨、General 总时长；仅将空值记为缺失，数值原样保留并将秒换算为毫秒。
function videoMetadata(result: MediaInfoResult | null): MediaMetadata {
  const tracks = result?.media?.track ?? []
  const videos = tracks.filter((track): track is VideoTrack => track['@type'] === 'Video')
  const video = videos.find(track => track.Default === 'Yes') ?? videos[0]
  const duration = tracks.find(track => track['@type'] === 'General')?.Duration
  return {
    width: video?.Width ?? undefined,
    height: video?.Height ?? undefined,
    durationMs: duration == null ? undefined : duration * 1000,
    fps: video?.FrameRate ?? undefined,
  }
}

// 初始化包含资源下载与编译，收到就绪消息才开始文件解析计时。显式时限分别覆盖两个阶段。
export function readVideoMetadata(file: File, signal?: AbortSignal, timeoutMs?: number): Promise<MediaMetadata> {
  return new Promise((resolve, reject) => {
    let worker: Worker | undefined
    let resource: ReturnType<typeof acquireWasm> | undefined
    let parsing = false
    let started = performance.now()
    let settled = false
    // 终态始终释放线程与监听器，防止迟到结果和同一文件的重复回写。
    const finish = (metadata: MediaMetadata = {}, canceled = false, invalidWasm = false) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
      worker?.terminate()
      resource?.release(invalidWasm)
      if (canceled) reject(new DOMException('已取消上传', 'AbortError'))
      else resolve(metadata)
    }
    // 取消与可选元数据失败分开传播，不能在用户取消后继续上传。
    const onAbort = () => finish({}, true)
    // 记录阶段和耗时，不输出文件名、文件内容或上传请求。
    const fail = (code: string, invalidWasm = false) => {
      if (settled) return
      console.warn('[视频预检]', code, { elapsedMs: Math.round(performance.now() - started) })
      finish({}, false, invalidWasm)
    }
    let timer = setTimeout(() => fail('WASM_INIT_TIMEOUT'), timeoutMs ?? 30000)
    signal?.addEventListener('abort', onAbort, { once: true })
    if (signal?.aborted) { onAbort(); return }
    try {
      // 独立线程使 WASM 初始化及同步解析也受主线程超时控制，并隔离并发文件。
      worker = new Worker(new URL('./videoMetadata.worker.ts', import.meta.url), { type: 'module' })
      worker.onmessage = ({ data }: MessageEvent<MediaInfoResult | 'ready' | null>) => {
        if (settled) return
        if (data === 'ready') {
          clearTimeout(timer)
          parsing = true
          started = performance.now()
          timer = setTimeout(() => fail('VIDEO_PARSE_TIMEOUT'), timeoutMs ?? 10000)
        } else if (data == null) {
          fail(parsing ? 'VIDEO_PARSE_FAILED' : 'WASM_INIT_FAILED', !parsing)
        } else {
          finish(videoMetadata(data))
        }
      }
      worker.onerror = event => { event.preventDefault(); fail(parsing ? 'VIDEO_PARSE_FAILED' : 'WORKER_LOAD_FAILED') }
      worker.onmessageerror = () => fail('WORKER_MESSAGE_FAILED')
      resource = acquireWasm()
      resource.data.then(wasm => {
        if (!settled) worker?.postMessage({ file, wasm })
      }).catch(() => fail('WASM_LOAD_FAILED'))
    } catch {
      fail('WORKER_LOAD_FAILED')
    }
  })
}
