// 管理新增节点的待聚焦身份、同批追加和占位替换，不直接移动视口。
import type { Node } from '@xyflow/react'
import { useRFStore } from '@/stores/canvasStore'
import type { CanvasNodeFocusRequest } from './canvasNodeFocus'
import type { createCanvasFocusDisplay } from './canvasFocusDisplay'

// 队列只属于一次画布监听。移除最后一个排队目标时通知调用方释放计时与可见性监听。
export function createCanvasFocusQueue(display: ReturnType<typeof createCanvasFocusDisplay>, onEmpty: () => void) {
  // 只有尚未展示的新增能触发动画。同批旧节点在执行时才参与包围框计算。
  const ids = new Set<string>()
  const removed = new Set<string>()
  const replacements = new Map<string, string[]>()
  const consumedBatches = new WeakSet<object>()
  const batchTargets = new WeakMap<object, Set<string>>()
  // 反向记录成员所在集合，删除时从原批次移除，避免重用 ID 的其他操作被带入。
  const membership = new Map<string, Set<string>>()
  const pendingBatches = new Set<object>()

  // 解除节点和本轮批次的双向关联，不保留对已删除节点的引用。
  const leaveBatch = (id: string) => {
    membership.get(id)?.delete(id)
    membership.delete(id)
  }

  // Job 先提交图再同步报告替换，延后清除真正移除的身份及其预览监听资格。
  const forgetRemoved = () => {
    if (!removed.size) return
    for (const id of removed) {
      display.forget(id)
      ids.delete(id)
      leaveBatch(id)
    }
    removed.clear()
    if (!ids.size) onEmpty()
  }

  // 按触发节点反查仍有新增的批次，避免每个批次都重新扫描所有身份。保留原来的批次追加顺序。
  const pendingTargets = (triggers: string[]) => {
    const result = new Set(triggers)
    if (!pendingBatches.size) return result
    const active = new Set(triggers.map(id => membership.get(id)))
    for (const batch of pendingBatches) {
      const members = batchTargets.get(batch)
      if (members && active.has(members)) members.forEach(id => result.add(id))
      else pendingBatches.delete(batch)
    }
    return result
  }

  // 点击提示时补上同批后到的节点，返回独立快照以便随后清空原队列。
  function latestTargets(targetIds: Set<string>, batches: object[]) {
    return new Set([...targetIds, ...batches.flatMap(batch => [...(batchTargets.get(batch) ?? [])])])
  }

  // 把通知中的占位身份逐级换成最新节点；删除或隐藏的目标由聚焦时过滤。
  const resolveIds = (targetIds: Iterable<string>): string[] => {
    const resolved = new Set<string>(), visited = new Set<string>()
    // 防止异常替换链成环，同时保留原提交顺序。
    const visit = (id: string) => {
      if (visited.has(id)) return
      visited.add(id)
      const next = replacements.get(id)
      if (next) next.forEach(visit)
      else resolved.add(id)
    }
    for (const id of targetIds) visit(id)
    return [...resolved]
  }

  // 同批只要还有新触发点，参与包围框计算的旧成员也要按本帧可见性过滤。
  function visibleTargets(byId: Map<string, Node>, showAll: boolean) {
    // 通知可能早于 Store 提交。旧通知不能借替换链拉回已经展示的节点。
    // 当前帧的直接目标和同批追加都跳过已删除或隐藏的节点。
    const visibleNode = (id: string) => {
      const node = byId.get(id)
      return node && !node.hidden ? node : undefined
    }
    const triggers = [...ids].filter(visibleNode)
    if (!triggers.length) return
    triggers.forEach(id => replacements.delete(id))
    const targetIds = showAll ? pendingTargets(triggers) : new Set(triggers)
    const targets = [...targetIds].flatMap(id => visibleNode(id) ?? [])
    return { targetIds, targets }
  }

  // 先迁移替换关系再决定是否需要动画，保证手动定位也能追踪到最新身份。
  function prepare(request: CanvasNodeFocusRequest) {
    // 同一调用栈也可能先删后加。重复使用的 ID 按新节点处理，替换则继承原来的展示状态。
    if (request.replacedId) removed.delete(request.replacedId)
    if (request.ids.some(id => removed.has(id))) forgetRemoved()
    const fresh = request.showAll && !request.replacedId ? request.ids.filter(id => !display.shown.has(id)) : request.ids
    if (!fresh.length) return
    const batch = request.focusBatch
    const targets = batch ? batchTargets.get(batch) ?? new Set<string>() : undefined
    const replacingQueued = request.replacedId !== undefined && ids.delete(request.replacedId)
    let retryFocus = false
    if (request.replacedId) {
      if (!request.ids.includes(request.replacedId)) replacements.set(request.replacedId, request.ids)
      retryFocus = display.replace(request.replacedId, request.ids)
      const tracked = targets?.has(request.replacedId)
      leaveBatch(request.replacedId)
      if (!replacingQueued && !tracked && !retryFocus) return
    }
    if (batch && targets) {
      for (const id of fresh) {
        leaveBatch(id)
        targets.add(id)
        membership.set(id, targets)
      }
      batchTargets.set(batch, targets)
      // 已展示的占位只更换身份时不重播动画，展开出更多结果才重新容纳整批。
      if (!replacingQueued && !retryFocus && request.replacedId && (!request.showAll || fresh.length === 1)) return
    }
    if (batch && consumedBatches.has(batch)) return
    return { batch, fresh, replacingQueued, retryFocus }
  }

  // 整图替换也可能等长或变长，保持同一调用栈内 Job 先删除后替换的机会。
  function subscribeRemovals() {
    return useRFStore.subscribe((state, previous) => {
      if ((!display.shown.size && !ids.size && !membership.size) || state.nodes === previous.nodes ||
        previous.nodes.every((node, index) => state.nodes[index]?.id === node.id)) return
      const live = new Set(state.nodes.map(node => node.id))
      const scheduled = removed.size > 0
      for (const node of previous.nodes) {
        if (!live.has(node.id) && (display.shown.has(node.id) || ids.has(node.id) || membership.has(node.id))) removed.add(node.id)
      }
      if (!scheduled && removed.size) queueMicrotask(forgetRemoved)
    })
  }

  // 切图只重置跨批次的身份记录，当前等待与动画由调用方按原顺序取消。
  function reset() {
    display.shown.clear()
    removed.clear()
    replacements.clear()
    membership.clear()
  }

  return {
    ids, pendingBatches, consumedBatches, prepare, pendingTargets, latestTargets, resolveIds,
    visibleTargets, forgetRemoved, subscribeRemovals, reset,
  }
}
