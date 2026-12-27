import React from 'react'
import type {
  ImageResourceSnapshot,
  ResourceKind,
  ResourceOwnerSurface,
  ResourcePriority,
  ResourceVariantKey,
} from '@/lib/resources/model/resourceTypes'
import { EMPTY_IMAGE_RESOURCE_SNAPSHOT } from '@/lib/resources/model/resourceTypes'
import { resourceManager } from '@/lib/resources/services/resourceManager'
import { useResourceRuntimeStore } from '@/stores/resourceRuntimeStore'

type UseImageResourceInput = {
  url: string | null | undefined
  kind?: ResourceKind
  variantKey?: ResourceVariantKey
  priority?: ResourcePriority
  enabled?: boolean
  ownerNodeId?: string | null
  ownerSurface?: ResourceOwnerSurface
  ownerRequestKey?: string
}

// 按组件生命周期申请和释放资源，仅返回展示阶段与地址；失败阶段仍支持图片回退。
export function useImageResource(input: UseImageResourceInput): ImageResourceSnapshot {
  const normalizedUrl = React.useMemo(() => (typeof input.url === 'string' ? input.url.trim() : ''), [input.url])
  const kind = input.kind ?? 'image'
  const variantKey = input.variantKey
  const priority = input.priority ?? 'visible'
  const enabled = input.enabled !== false
  const ownerSurface = input.ownerSurface
  const ownerNodeId = input.ownerNodeId ?? null
  const ownerRequestKey = React.useMemo(() => (
    input.ownerRequestKey
    ?? `${ownerSurface ?? 'task-node-main-image'}:${ownerNodeId ?? 'global'}:${normalizedUrl}:${kind}:${variantKey ?? 'original'}`
  ), [input.ownerRequestKey, ownerNodeId, ownerSurface, normalizedUrl, kind, variantKey])
  const [resourceId, setResourceId] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (!enabled || !normalizedUrl) {
      setResourceId(null)
      return
    }
    const acquiredId = resourceManager.acquireImage({
      url: normalizedUrl,
      kind,
      variantKey,
      priority,
      owner: ownerSurface
        ? {
            ownerNodeId,
            ownerSurface,
            ownerRequestKey,
          }
        : null,
    })
    setResourceId(acquiredId)
    return () => {
      resourceManager.releaseImage(acquiredId, ownerRequestKey)
    }
  }, [enabled, kind, normalizedUrl, ownerNodeId, ownerRequestKey, ownerSurface, priority, variantKey])

  React.useEffect(() => {
    if (!resourceId) return
    resourceManager.updateImagePriority(resourceId, priority)
  }, [priority, resourceId])

  return useResourceRuntimeStore(
    React.useCallback(
      (state): ImageResourceSnapshot => {
        if (!resourceId) return EMPTY_IMAGE_RESOURCE_SNAPSHOT
        const entry = state.imageEntries[resourceId]
        if (!entry) return EMPTY_IMAGE_RESOURCE_SNAPSHOT
        return {
          state: entry.state,
          renderUrl: entry.decoded?.renderUrl ?? null,
        }
      },
      [resourceId],
    ),
  )
}
