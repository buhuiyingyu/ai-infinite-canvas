// 汇总图片缓存字节数，为资源管理器提供内存预算依据。
import type { ImageResourceEntry } from '@/lib/resources/model/resourceTypes'
import type { ResourceRuntimeDiagnostics } from '@/stores/resourceRuntimeStore'

export function estimateImageResourceBytes(blobSize: number | null | undefined): number | null {
  if (typeof blobSize !== 'number' || !Number.isFinite(blobSize) || blobSize <= 0) return null
  return Math.trunc(blobSize)
}

export function sumEstimatedBytes(entries: Record<string, ImageResourceEntry>): number {
  return Object.values(entries).reduce((total, entry) => {
    if (typeof entry.estimatedBytes !== 'number' || !Number.isFinite(entry.estimatedBytes) || entry.estimatedBytes <= 0) {
      return total
    }
    return total + entry.estimatedBytes
  }, 0)
}

// 仅汇总资源回收预算使用的字节数，不维护无消费者的诊断计数。
export function rebuildResourceRuntimeDiagnostics(
  entries: Record<string, ImageResourceEntry>,
): ResourceRuntimeDiagnostics {
  return { totalEstimatedBytes: sumEstimatedBytes(entries) }
}
