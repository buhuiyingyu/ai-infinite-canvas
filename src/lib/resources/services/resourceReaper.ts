// 按引用、优先级和访问时间选择回收资源，预算计算只用于确定候选范围。
import type { ImageResourceEntry, ImageResourceId, ResourcePriority } from '@/lib/resources/model/resourceTypes'

export type ResourceTrimPlan = {
  resourceIds: ImageResourceId[]
}

const PRIORITY_RANK: Record<ResourcePriority, number> = {
  critical: 0,
  visible: 1,
  prefetch: 2,
  background: 3,
}

function getEstimatedBytes(entry: ImageResourceEntry): number {
  if (typeof entry.estimatedBytes !== 'number' || !Number.isFinite(entry.estimatedBytes) || entry.estimatedBytes <= 0) {
    return 0
  }
  return entry.estimatedBytes
}

function isTrimEligible(entry: ImageResourceEntry): boolean {
  return entry.refCount <= 0 && Boolean(entry.decoded?.objectUrl || entry.decoded?.imageBitmap)
}

function compareTrimCandidate(left: ImageResourceEntry, right: ImageResourceEntry): number {
  const byPriority = PRIORITY_RANK[right.descriptor.priority] - PRIORITY_RANK[left.descriptor.priority]
  if (byPriority !== 0) return byPriority
  const byLastAccess = left.lastAccessAt - right.lastAccessAt
  if (byLastAccess !== 0) return byLastAccess
  return left.createdAt - right.createdAt
}

// 按内存预算选择足够的无引用资源，不回收仍在使用的句柄。
export function buildBudgetTrimPlan(
  entries: Record<ImageResourceId, ImageResourceEntry>,
  maxEstimatedBytes: number,
  currentEstimatedBytes: number,
): ResourceTrimPlan {
  if (!Number.isFinite(maxEstimatedBytes) || maxEstimatedBytes <= 0) {
    return {
      resourceIds: [],
    }
  }
  if (currentEstimatedBytes <= maxEstimatedBytes) {
    return {
      resourceIds: [],
    }
  }

  const candidates = Object.values(entries)
    .filter(isTrimEligible)
    .sort(compareTrimCandidate)

  let remainingBytes = currentEstimatedBytes
  const resourceIds: ImageResourceId[] = []

  for (const entry of candidates) {
    if (remainingBytes <= maxEstimatedBytes) break
    const estimatedBytes = getEstimatedBytes(entry)
    resourceIds.push(entry.id)
    remainingBytes -= estimatedBytes
  }

  return {
    resourceIds,
  }
}

// 非预算回收沿用统一候选排序，按调用方限制选择资源。
export function buildTrimPlan(
  entries: Record<ImageResourceId, ImageResourceEntry>,
  limit: number,
): ResourceTrimPlan {
  const candidates = Object.values(entries)
    .filter(isTrimEligible)
    .sort(compareTrimCandidate)
    .slice(0, Math.max(0, limit))

  return {
    resourceIds: candidates.map((entry) => entry.id),
  }
}
