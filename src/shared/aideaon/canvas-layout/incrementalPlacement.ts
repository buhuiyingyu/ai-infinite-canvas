// 由共享源码迁入 Aideaon；本地适配与来源见 docs/engineering/development.md。
// 增量布局仅移动新节点；根据相邻节点放入首个空闲纵向位置，保留已有节点。算法无运行时依赖，按 id 稳定排序，支持重复执行。

import { LAYOUT_GAP_Y, LAYOUT_RANK_GAP_X } from './balancedDagLayout'
import {
  compareCanvasHarnessCalls,
  compareCanvasLayoutItemPaths,
  compareCanvasLayoutStagePaths,
  getCanvasExecutionWaveKey,
  getCanvasLayoutStageKey,
  isCanvasHarnessOriginV2,
  type CanvasHarnessOrigin,
  type CanvasHarnessOriginV2,
} from './harnessOrigin'

export const LAYOUT_WAVE_SLOT_STRIDE_Y = 800
export const LAYOUT_TURN_GAP_X = 256

export type PlacementBox = {
  id: string
  x: number
  y: number
  w: number
  h: number
  origin?: CanvasHarnessOrigin | null
}
export type PlacementEdge = { source: string; target: string }
export type IncrementalPlacementOptions = { rankGapX?: number; gapY?: number }

function finitePositive(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback
}

function average(values: number[]): number {
  return values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : 0
}

function compareHarnessBoxes(left: PlacementBox, right: PlacementBox): number {
  const a = left.origin
  const b = right.origin
  if (!a && !b) return left.id.localeCompare(right.id)
  if (!a) return 1
  if (!b) return -1
  return a.conversationTurnIndex - b.conversationTurnIndex
    || a.llmTurnIndex - b.llmTurnIndex
    || a.executionBatchIndex - b.executionBatchIndex
    || a.agentId.localeCompare(b.agentId)
    || compareCanvasHarnessCalls(a, b)
    || left.id.localeCompare(right.id)
}

function assignActiveHierarchicalStages(
  boxes: readonly PlacementBox[],
  newIds: ReadonlySet<string>,
  rankGapX: number,
  gapY: number,
): Map<string, { x: number; y: number }> {
  const result = new Map<string, { x: number; y: number }>()
  const working = boxes.map((box) => ({ ...box }))
  const activeStageByKey = new Map<string, CanvasHarnessOriginV2>()
  for (const box of working) {
    if (!newIds.has(box.id) || !box.origin || !isCanvasHarnessOriginV2(box.origin)) continue
    activeStageByKey.set(getCanvasLayoutStageKey(box.origin), box.origin)
  }
  const activeStages = [...activeStageByKey.values()].sort((left, right) => (
    left.conversationTurnIndex - right.conversationTurnIndex
    || left.conversationTurnId.localeCompare(right.conversationTurnId)
    || compareCanvasLayoutStagePaths(left.layoutStagePath, right.layoutStagePath)
  ))

  for (const activeOrigin of activeStages) {
    const activeKey = getCanvasLayoutStageKey(activeOrigin)
    const members = working.filter((box) => (
      box.origin
      && isCanvasHarnessOriginV2(box.origin)
      && getCanvasLayoutStageKey(box.origin) === activeKey
    ))
    const existingMembers = members.filter((box) => !newIds.has(box.id))
    const sameTurnPredecessors = working.filter((box) => {
      const origin = box.origin
      if (!origin || origin.conversationTurnId !== activeOrigin.conversationTurnId) return false
      if (!isCanvasHarnessOriginV2(origin)) return true
      return compareCanvasLayoutStagePaths(origin.layoutStagePath, activeOrigin.layoutStagePath) < 0
    })
    const earlierTurnBoxes = working.filter((box) => (
      box.origin && box.origin.conversationTurnIndex < activeOrigin.conversationTurnIndex
    ))
    const originlessBoxes = working.filter((box) => !box.origin && !newIds.has(box.id))

    let stageX = 0
    if (existingMembers.length > 0) {
      stageX = Math.min(...existingMembers.map((box) => box.x))
    } else if (sameTurnPredecessors.length > 0) {
      stageX = Math.max(...sameTurnPredecessors.map((box) => box.x + box.w)) + rankGapX
    } else if (earlierTurnBoxes.length > 0) {
      stageX = Math.max(...earlierTurnBoxes.map((box) => box.x + box.w)) + LAYOUT_TURN_GAP_X
    } else if (originlessBoxes.length > 0) {
      stageX = Math.max(...originlessBoxes.map((box) => box.x + box.w)) + rankGapX
    }

    const stageTop = existingMembers.length > 0
      ? Math.min(...existingMembers.map((box) => box.y))
      : sameTurnPredecessors.length > 0
        ? Math.min(...sameTurnPredecessors.map((box) => box.y))
        : earlierTurnBoxes.length > 0
          ? Math.min(...earlierTurnBoxes.map((box) => box.y))
          : 0

    members.sort((left, right) => {
      const leftOrigin = left.origin as CanvasHarnessOriginV2
      const rightOrigin = right.origin as CanvasHarnessOriginV2
      return compareCanvasLayoutItemPaths(leftOrigin.layoutItemPath, rightOrigin.layoutItemPath)
        || compareCanvasHarnessCalls(leftOrigin, rightOrigin)
        || left.id.localeCompare(right.id)
    })
    let y = stageTop
    for (const member of members) {
      member.x = stageX
      member.y = y
      result.set(member.id, { x: member.x, y: member.y })
      y += member.h + gapY
    }
  }
  return result
}

// 按全图最长路径确定依赖层级，环中的节点保留在第 0 层，保证先放置上游。
function computeRanks(
  boxes: readonly PlacementBox[],
  incoming: Map<string, string[]>,
  outgoing: Map<string, string[]>,
): Map<string, number> {
  const indeg = new Map<string, number>()
  const rank = new Map<string, number>()
  for (const box of boxes) {
    indeg.set(box.id, (incoming.get(box.id) ?? []).length)
    rank.set(box.id, 0)
  }
  const ready: string[] = []
  indeg.forEach((degree, id) => {
    if (degree === 0) ready.push(id)
  })
  let cursor = 0
  while (cursor < ready.length) {
    const source = ready[cursor++]
    const sourceRank = rank.get(source) ?? 0
    for (const target of outgoing.get(source) ?? []) {
      if (sourceRank + 1 > (rank.get(target) ?? 0)) rank.set(target, sourceRank + 1)
      const nextDegree = (indeg.get(target) ?? 0) - 1
      indeg.set(target, nextDegree)
      if (nextDegree === 0) ready.push(target)
    }
  }
  return rank
}

// 沿纵向避开横向投影重叠的节点；按顶部排序后单次扫描，保持结果稳定。
function resolveColumnY(
  node: PlacementBox,
  startY: number,
  placed: readonly PlacementBox[],
  gapY: number,
): number {
  const column = placed
    .filter((other) => node.x < other.x + other.w && other.x < node.x + node.w)
    .sort((a, b) => a.y - b.y)
  let y = startY
  for (const other of column) {
    const verticalOverlap = y < other.y + other.h + gapY && other.y < y + node.h + gapY
    if (verticalOverlap) y = other.y + other.h + gapY
  }
  return y
}

export function assignIncrementalPositions(
  boxes: readonly PlacementBox[],
  edges: readonly PlacementEdge[],
  newIds: ReadonlySet<string>,
  options?: IncrementalPlacementOptions,
): Map<string, { x: number; y: number }> {
  const result = new Map<string, { x: number; y: number }>()
  if (newIds.size === 0) return result

  const rankGapX = finitePositive(options?.rankGapX, LAYOUT_RANK_GAP_X)
  const gapY = finitePositive(options?.gapY, LAYOUT_GAP_Y)

  const boxById = new Map(boxes.map((box) => [box.id, box] as const))
  const placed: PlacementBox[] = []
  const newBoxes: PlacementBox[] = []
  for (const box of boxes) {
    const copy = { ...box }
    if (newIds.has(box.id)) newBoxes.push(copy)
    else placed.push(copy)
  }
  if (newBoxes.length === 0) return result

  if (newBoxes.every((box) => box.origin && isCanvasHarnessOriginV2(box.origin))) {
    return assignActiveHierarchicalStages(boxes, newIds, rankGapX, gapY)
  }

  // 在放置新节点前记录已有图的右边界与上边界，使孤立新节点在同一列纵向排列。
  const existingRight = placed.length ? Math.max(...placed.map((b) => b.x + b.w)) : null
  const existingTop = placed.length ? Math.min(...placed.map((b) => b.y)) : 0

  const incoming = new Map<string, string[]>()
  const outgoing = new Map<string, string[]>()
  for (const box of boxes) {
    incoming.set(box.id, [])
    outgoing.set(box.id, [])
  }
  for (const edge of edges) {
    if (edge.source === edge.target) continue
    if (!boxById.has(edge.source) || !boxById.has(edge.target)) continue
    outgoing.get(edge.source)!.push(edge.target)
    incoming.get(edge.target)!.push(edge.source)
  }

  const rank = computeRanks(boxes, incoming, outgoing)
  newBoxes.sort((a, b) => {
    if (a.origin || b.origin) return compareHarnessBoxes(a, b)
    const rankDiff = (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0)
    if (rankDiff !== 0) return rankDiff
    return a.id.localeCompare(b.id)
  })

  const placedById = new Map(placed.map((box) => [box.id, box] as const))

  for (const node of newBoxes) {
    const sources = (incoming.get(node.id) ?? [])
      .map((id) => placedById.get(id))
      .filter((box): box is PlacementBox => Boolean(box))
    const targets = (outgoing.get(node.id) ?? [])
      .map((id) => placedById.get(id))
      .filter((box): box is PlacementBox => Boolean(box))

    let anchorX: number
    let desiredY: number
    if (node.origin) {
      const waveKey = getCanvasExecutionWaveKey(node.origin)
      const waveSiblings = placed.filter((candidate) =>
        candidate.origin && getCanvasExecutionWaveKey(candidate.origin) === waveKey
      )
      if (waveSiblings.length > 0) {
        anchorX = Math.min(...waveSiblings.map((candidate) => candidate.x))
        const baseY = Math.min(...waveSiblings.map((candidate) =>
          candidate.y - candidate.origin!.executionBatchCallIndex * LAYOUT_WAVE_SLOT_STRIDE_Y
        ))
        desiredY = baseY + node.origin.executionBatchCallIndex * LAYOUT_WAVE_SLOT_STRIDE_Y
      } else {
        const sameTurn = placed.filter((candidate) =>
          candidate.origin?.conversationTurnId === node.origin!.conversationTurnId
        )
        if (sameTurn.length > 0) {
          anchorX = Math.max(...sameTurn.map((candidate) => candidate.x + candidate.w)) + rankGapX
          const turnTop = Math.min(...sameTurn.map((candidate) => candidate.y))
          desiredY = turnTop + node.origin.executionBatchCallIndex * LAYOUT_WAVE_SLOT_STRIDE_Y
        } else {
          const earlierTurns = placed.filter((candidate) =>
            candidate.origin && candidate.origin.conversationTurnIndex < node.origin!.conversationTurnIndex
          )
          const priorBoxes = earlierTurns.length > 0 ? earlierTurns : placed
          anchorX = priorBoxes.length > 0
            ? Math.max(...priorBoxes.map((candidate) => candidate.x + candidate.w)) + LAYOUT_TURN_GAP_X
            : 0
          const turnTop = priorBoxes.length > 0
            ? Math.min(...priorBoxes.map((candidate) => candidate.y))
            : 0
          desiredY = turnTop + node.origin.executionBatchCallIndex * LAYOUT_WAVE_SLOT_STRIDE_Y
        }
      }
    } else if (sources.length > 0) {
      // 放在最靠右的上游节点右侧一个依赖层级。
      anchorX = Math.max(...sources.map((s) => s.x + s.w)) + rankGapX
      desiredY = average(sources.map((s) => s.y + s.h / 2)) - node.h / 2
    } else if (targets.length > 0) {
      // 放在最近的下游节点左侧一个依赖层级。
      anchorX = Math.min(...targets.map((t) => t.x)) - rankGapX - node.w
      desiredY = average(targets.map((t) => t.y + t.h / 2)) - node.h / 2
    } else if (existingRight !== null) {
      // 孤立节点放入已有图右侧的新列。
      anchorX = existingRight + rankGapX
      desiredY = existingTop
    } else {
      anchorX = 0
      desiredY = 0
    }

    node.x = anchorX
    node.y = resolveColumnY(node, desiredY, placed, gapY)
    placed.push(node)
    placedById.set(node.id, node)
    result.set(node.id, { x: node.x, y: node.y })
  }

  return result
}
