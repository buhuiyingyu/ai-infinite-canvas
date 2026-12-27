/// <reference lib="webworker" />
// 在独立线程按需读取视频文件片段；解析器与 WASM 随站点部署，不访问外部 CDN。
import mediaInfoFactory, { type MediaInfo } from 'mediainfo.js'

const workerScope = self as DedicatedWorkerGlobalScope

// 每个 Worker 只分析一个文件，完成后关闭解析器；超时和取消由主线程直接终止 Worker。
workerScope.onmessage = async ({ data: { file, wasm } }: MessageEvent<{ file: File; wasm: Blob }>) => {
  let mediaInfo: MediaInfo<'object'> | undefined
  const wasmUrl = URL.createObjectURL(wasm)
  try {
    mediaInfo = await mediaInfoFactory({ format: 'object', locateFile: () => wasmUrl })
    // 独立通知主线程开始解析计时，避免慢速网络消耗文件读取预算。
    workerScope.postMessage('ready')
    const result = await mediaInfo.analyzeData(file.size, async (size, offset) =>
      new Uint8Array(await file.slice(offset, offset + size).arrayBuffer()))
    workerScope.postMessage(result)
  } catch {
    // 元数据失败不代表上传失败，主线程会保留其他可取得的文件描述。
    workerScope.postMessage(null)
  } finally {
    URL.revokeObjectURL(wasmUrl)
    mediaInfo?.close()
  }
}
