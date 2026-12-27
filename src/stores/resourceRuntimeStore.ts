// 管理图片资源句柄、调度队列与内存预算，保留实际调度所需状态。
import { create } from 'zustand'
import type {
  ImageResourceEntry,
  ImageResourceId,
} from '@/lib/resources/model/resourceTypes'

export type ResourceRuntimeDiagnostics = { totalEstimatedBytes: number }

export type ResourceRuntimeState = {
  imageEntries: Record<ImageResourceId, ImageResourceEntry>
  queuedImageIds: ImageResourceId[]
  queuedDecodeIds: ImageResourceId[]
  activeDownloads: number
  activeBatchJobs: number
  maxConcurrentBatchJobs: number
  activeDecodes: number
  maxConcurrentDownloads: number
  maxConcurrentDecodes: number
  maxEstimatedBytes: number
  viewportMoving: boolean
  nodeDragging: boolean
  backgroundPaused: boolean
  diagnostics: ResourceRuntimeDiagnostics
}

// 初始化资源调度状态，内存用量由资源表更新时重新汇总。
export const useResourceRuntimeStore = create<ResourceRuntimeState>(() => ({
  imageEntries: {},
  queuedImageIds: [],
  queuedDecodeIds: [],
  activeDownloads: 0,
  activeBatchJobs: 0,
  maxConcurrentBatchJobs: 1,
  activeDecodes: 0,
  maxConcurrentDownloads: 4,
  maxConcurrentDecodes: 2,
  maxEstimatedBytes: 192 * 1024 * 1024,
  viewportMoving: false,
  nodeDragging: false,
  backgroundPaused: false,
  diagnostics: { totalEstimatedBytes: 0 },
}))
