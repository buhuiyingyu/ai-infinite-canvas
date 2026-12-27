export type ResourcePriority = 'critical' | 'visible' | 'prefetch' | 'background'

export type ResourceLifecycleState = 'idle' | 'queued' | 'loading' | 'ready' | 'failed' | 'released'

export type ResourceKind = 'image' | 'thumbnail' | 'preview' | 'mosaicSource' | 'videoFrame'

export type ResourceVariantKey = 'thumbnail' | 'preview' | 'original' | 'mosaic-source' | 'video-frame'

export type ResourceOwnerSurface =
  | 'task-node-main-image'
  | 'task-node-candidate'
  | 'task-node-upstream-reference'
  | 'preview-modal'
  | 'mosaic-runner'
  | 'reference-sheet'

export type ImageResourceId = string

export type ResourceTrimReason = 'manual' | 'interaction' | 'ttl' | 'lru' | 'budget-exceeded' | 'viewport-out'

export type ResourceDescriptor = {
  url: string
  priority: ResourcePriority
}

export type ResourceOwner = {
  ownerNodeId: string | null
  ownerSurface: ResourceOwnerSurface
  ownerRequestKey: string
}

export type DecodedImageResource = {
  objectUrl: string | null
  imageBitmap: ImageBitmap | null
  renderUrl: string | null
}

export type ResourceHandle = {
  id: ImageResourceId
  descriptor: ResourceDescriptor
  state: ResourceLifecycleState
  refCount: number
  lastAccessAt: number
  createdAt: number
  estimatedBytes: number | null
  failureReason: string | null
  owners: ResourceOwner[]
  decoded: DecodedImageResource | null
}

export type ImageResourceEntry = ResourceHandle

export type AcquireImageResourceInput = {
  url: string
  kind?: ResourceKind
  variantKey?: ResourceVariantKey
  priority?: ResourcePriority
  owner?: Partial<ResourceOwner> | null
}

export type ImageResourceSnapshot = {
  state: ResourceLifecycleState
  renderUrl: string | null
}

export const EMPTY_IMAGE_RESOURCE_SNAPSHOT: ImageResourceSnapshot = {
  state: 'idle',
  renderUrl: null,
}
