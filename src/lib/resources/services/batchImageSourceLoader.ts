import { resourceManager } from './resourceManager'
import { useResourceRuntimeStore } from '@/stores/resourceRuntimeStore'
import type { ImageResourceId, ResourcePriority } from '@/lib/resources/model/resourceTypes'

export type BatchImageSource = {
  resourceId: ImageResourceId
  source: CanvasImageSource
  width: number
  height: number
  release: () => void
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.decoding = 'async'
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('图片元素加载失败'))
    image.src = src
  })
}

// 对已就绪和订阅后就绪的资源加载同一种图片元素，订阅在成功或失败时立即解除。
function waitForResourceReady(resourceId: ImageResourceId): Promise<HTMLImageElement> {
  const current = useResourceRuntimeStore.getState().imageEntries[resourceId]
  if (current?.state === 'ready' && current.decoded?.renderUrl) {
    return loadImageElement(current.decoded.renderUrl)
  }

  return new Promise((resolve, reject) => {
    const unsubscribe = useResourceRuntimeStore.subscribe((state) => {
      const entry = state.imageEntries[resourceId]
      if (!entry) {
        unsubscribe()
        reject(new Error('资源就绪前缺少资源记录'))
        return
      }
      if (entry.state === 'failed') {
        unsubscribe()
        reject(new Error(entry.failureReason || '资源加载失败'))
        return
      }
      if (entry.state !== 'ready' || !entry.decoded?.renderUrl) return
      unsubscribe()
      void loadImageElement(entry.decoded.renderUrl).then(resolve, reject)
    })
  })
}

type LoadBatchImageSourceOptions = {
  priority?: ResourcePriority
}

// 为批处理申请图片资源，加载失败时自动释放，成功时由调用方在绘制后释放。
export async function loadBatchImageSource(
  url: string,
  options?: LoadBatchImageSourceOptions,
): Promise<BatchImageSource> {
  const ownerRequestKey = `batch:${url}`
  const resourceId = resourceManager.acquireImage({
    url,
    priority: options?.priority ?? 'visible',
    owner: {
      ownerSurface: 'mosaic-runner',
      ownerRequestKey,
    },
  })
  if (!resourceId) {
    throw new Error('批量图片源地址为空')
  }

  let released = false
  // 同一份申请只归还一次，避免重复清理影响其他使用者。
  const release = () => {
    if (released) return
    released = true
    resourceManager.releaseImage(resourceId, ownerRequestKey)
  }

  try {
    const source = await waitForResourceReady(resourceId)
    return {
      resourceId,
      source,
      width: source.naturalWidth || source.width,
      height: source.naturalHeight || source.height,
      release,
    }
  } catch (error) {
    release()
    throw error
  }
}
