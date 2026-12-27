import type { ImageWorkerResponseMessage } from './imageTransport.protocol'

type WorkerLoadSuccess = {
  blob: Blob
}

type InflightRequest = {
  resolve: (value: WorkerLoadSuccess) => void
  reject: (reason?: unknown) => void
}

function createAbortError(): Error {
  const error = new Error('图片获取任务已中止')
  error.name = 'AbortError'
  return error
}

class ImageTransportClient {
  private worker: Worker | null = null
  private inflight = new Map<string, InflightRequest>()
  private nextRequestId = 0

  private ensureWorker(): Worker {
    if (typeof Worker === 'undefined') {
      throw new Error('当前环境不支持图片传输工作线程')
    }
    if (!this.worker) {
      this.worker = new Worker(new URL('./imageTransport.worker.ts', import.meta.url), { type: 'module' })
      this.worker.addEventListener('message', this.handleMessage)
      this.worker.addEventListener('error', this.handleWorkerError)
    }
    return this.worker
  }

  private readonly handleMessage = (event: MessageEvent<ImageWorkerResponseMessage>): void => {
    const message = event.data
    const inflight = this.inflight.get(message.requestId)
    if (!inflight) return
    this.inflight.delete(message.requestId)
    if (message.type === 'loaded') {
      inflight.resolve({ blob: message.blob })
      return
    }
    if (message.type === 'aborted') {
      inflight.reject(createAbortError())
      return
    }
    inflight.reject(new Error(message.error))
  }

  private readonly handleWorkerError = (): void => {
    const error = new Error('图片传输工作线程异常退出')
    const inflightEntries = [...this.inflight.values()]
    this.inflight.clear()
    for (const inflight of inflightEntries) {
      inflight.reject(error)
    }
    if (this.worker) {
      this.worker.removeEventListener('message', this.handleMessage)
      this.worker.removeEventListener('error', this.handleWorkerError)
      this.worker.terminate()
      this.worker = null
    }
  }

  load(url: string): { promise: Promise<WorkerLoadSuccess>; abort: () => void } {
    const worker = this.ensureWorker()
    const requestId = `image-worker:${this.nextRequestId}`
    this.nextRequestId += 1

    const promise = new Promise<WorkerLoadSuccess>((resolve, reject) => {
      this.inflight.set(requestId, { resolve, reject })
      worker.postMessage({
        type: 'load',
        requestId,
        url,
      })
    })

    return {
      promise,
      abort: () => {
        const inflight = this.inflight.get(requestId)
        if (!inflight) return
        this.inflight.delete(requestId)
        inflight.reject(createAbortError())
        worker.postMessage({
          type: 'abort',
          requestId,
        })
      },
    }
  }

  dispose(): void {
    const error = createAbortError()
    for (const inflight of this.inflight.values()) inflight.reject(error)
    this.inflight.clear()
    if (!this.worker) return
    this.worker.removeEventListener('message', this.handleMessage)
    this.worker.removeEventListener('error', this.handleWorkerError)
    this.worker.terminate()
    this.worker = null
  }
}

export const imageTransportClient = new ImageTransportClient()

if (import.meta.hot) {
  import.meta.hot.dispose(() => imageTransportClient.dispose())
}
