// 比较画布运行态与已读卡片包，按节点、组结构及画布元数据分别提交变更。
import type { CanvasGraph, GraphNode } from '@/page/canvaspage/graphDocument'
import { removeGraphNode, ungroupGraphNode } from '@/page/canvaspage/graphDocument'
import type { CardBundle, CardReceipt } from '@/api/flows'
import { postFlowNodesDelete, postFlowNodesSave, putFlowMetadata } from '@/api/flows'
import { createUuidV7 } from '@/lib/uuid'
import { useRFStore } from '@/stores/canvasStore'
import { graphNodeToGroupData, groupDataToGraphNode } from '@/page/canvaspage/canvasGroupData'
import { getCachedCanvasGraph } from './flowGraphAdapter'
import { commitServerFlowGraph, getCachedServerFlow, getServerFlow } from './flowService'
import { excludeRejectedNodes, noteUnavailableNodes, reconcileRejectedNodes } from './rejectedCanvasNodes'
import { CanvasReadbackError } from './canvasSaveError'
import { CARD_BUNDLE_LIMIT, contentChanged, pendingConnectionSaves, planCardBundleChanges, stableStringify, type GraphBundle } from './cardBundleChanges'
export { contentChanged }

const pendingWrites = new Map<string, (desired: CanvasGraph) => Promise<void>>()
const conflictedFlows = new Map<string, CanvasGraph>()
const unknownFlowVersions = new Map<string, CanvasGraph>()
// 仅用于通知外层重新计算差量，不能沿用失效批次的操作身份或继续提交已冻结的后续批次。
class RecomputeAfterMissingNode extends Error {}

/** 读取节点的非负整数版本，缺失时阻止覆盖已存在节点。 */
function readVersion(node: GraphNode): number {
  if (typeof node.version !== 'number' || !Number.isSafeInteger(node.version) || node.version < 0) throw new Error(`节点版本无效：${node.id}`)
  return node.version
}

/** 冻结一次写入及其后续确认步骤；事件重试复用原正文，已写成功时只重试确认。 */
async function submitOperation<TBody extends object, T>(flowId: string, body: TBody, send: (payload: TBody & { operationId: string }) => Promise<T>, confirm: (result: T, operationId: string) => void | Promise<void>): Promise<void> {
  const payload = structuredClone({ ...body, operationId: createUuidV7() })
  let result: T
  let written = false
  /** 先完成未确认的事务，再允许使用新基线计算下一轮差量。 */
  const resume = async () => {
    if (!written) {
      try {
        result = await send(payload)
        written = true
      } catch (error) {
        const failure = error as { status?: unknown; code?: unknown; response?: { status?: unknown } }
        const code = failure.code
        if ((code === 310135 || code === 310140) && 'nodeList' in payload && Array.isArray(payload.nodeList)) {
          // 业务明确拒绝后只补查。超时、断网等结果未知的操作仍按原身份重试。
          const cards: Array<{ nodeId: string; data: CardBundle }> = payload.nodeList
          const rejectedBaseline = getCachedCanvasGraph(flowId)
          // 只允许当前核对任务解除自己的挂起状态，避免切换画布后的回执误清新事务。
          const verify = async (desired?: CanvasGraph) => {
            // 重新进入画布已取得新基线，不能让旧页面的权限错误永久阻塞新编辑。
            if (code === 310140 && desired && getCachedCanvasGraph(flowId) !== rejectedBaseline) {
              if (pendingWrites.get(flowId) === verify) pendingWrites.delete(flowId)
              return
            }
            if (code === 310140 && ('removeGroups' in payload || cards.some(card => card.data.group_data))) {
              throw new Error('分组保存失败，请核对画布和访问权限。修改仅保留在当前页面。')
            }
            await reconcileRejectedNodes(flowId, cards, desired, code)
            if (pendingWrites.get(flowId) === verify) pendingWrites.delete(flowId)
          }
          pendingWrites.set(flowId, verify)
          await verify()
          if (code === 310140) throw new RecomputeAfterMissingNode('部分节点已不可用，请核对画布后重试')
          throw error
        }
        const status = Number(failure.status ?? failure.response?.status ?? failure.code)
        if (status === 409) {
          const baseline = getCachedCanvasGraph(flowId)
          if (baseline) conflictedFlows.set(flowId, baseline)
        } else if (status >= 400 && status < 500 && status !== 408 && status !== 429) {
          // 参数等明确拒绝没有产生提交，允许用户修正后生成新正文，避免永久重放无效操作。
          pendingWrites.delete(flowId)
        }
        throw error
      }
    }
    await confirm(result!, payload.operationId)
    pendingWrites.delete(flowId)
  }
  pendingWrites.set(flowId, resume)
  await resume()
}

/** 每批节点保存成功后回读一次，仅更新差量缓存，不覆盖期间产生的运行态编辑。 */
async function refreshWrittenFlow(flowId: string, minimumVersions?: ReadonlyMap<string, number>) {
  // 此时本次写入回执已经推进版本。比较回读前后的已确认图，避免把远端消失的旧卡当成新增。
  const previous = getCachedCanvasGraph(flowId)
  const flow = await getServerFlow(flowId, minimumVersions)
  if (previous && flow.data.graph) noteUnavailableNodes(flowId, previous, flow.data.graph, flow.projectData?.id)
  unknownFlowVersions.delete(flowId)
  return flow
}

/** 删除成功后仅确认删除及其结构影响，不把同轮其他节点编辑误记为已保存。 */
function commitDeletedNodes(flowId: string, nodeIds: string[], receipt: CardReceipt): void {
  const baseline = getCachedCanvasGraph(flowId)
  if (!baseline) throw new Error('画布版本基线丢失')
  const removed = new Set(nodeIds)
  // 删除回执只确认节点消失；受影响的幸存卡仍须显式提交清理后的连接。
  const pending = pendingConnectionSaves.get(flowId) ?? new Set<string>()
  for (const id of removed) pending.delete(id)
  for (const node of baseline.nodes) if (!removed.has(node.id) &&
    [...node.connections.incoming, ...node.connections.outgoing].some(ref => removed.has(ref.id))) pending.add(node.id)
  if (pending.size) pendingConnectionSaves.set(flowId, pending)
  const affectedGroups = new Set(baseline.nodes.filter(node => removed.has(node.id) && node.group_id).map(node => node.group_id!))
  let graph = nodeIds.reduce(removeGraphNode, baseline)
  for (const item of receipt.items) {
    if (!Number.isSafeInteger(item.version) || item.version < 0) throw new Error('画布删除回执节点版本无效')
    if (!item.isDeleted) continue
    // 回执中的结构组删除不表示删除幸存成员，必须保留其绝对位置。
    graph = graph.nodes.some(node => node.id === item.nodeId && node.node_type === 'group')
      ? ungroupGraphNode(graph, item.nodeId) : removeGraphNode(graph, item.nodeId)
  }
  for (const id of affectedGroups) {
    if (graph.nodes.filter(node => node.group_id === id).length <= 1) graph = ungroupGraphNode(graph, id)
  }
  const versions = new Map(receipt.items.filter(item => !item.isDeleted).map(item => [item.nodeId, item.version]))
  graph = { ...graph, nodes: graph.nodes.map(node => ({ ...node, version: versions.get(node.id) ?? node.version })) }
  commitServerFlowGraph(flowId, graph)
  // 删除回执没有画布顶层版本；删除本身不查询，后续改名才按需读取。
  unknownFlowVersions.set(flowId, getCachedCanvasGraph(flowId)!)
}

/** 保留当前已确认版本并转换组根协议；内部空容器不进入 group_data。 */
function prepareBundle(bundle: GraphBundle, previous: Map<string, GraphNode>): CardBundle {
  const group = bundle.group_data ?? null
  const groupData = group ? graphNodeToGroupData({ ...group, version: readVersion(previous.get(group.id) ?? group) }) : undefined
  const nodes = bundle.nodes.map(node => ({ ...node, version: readVersion(previous.get(node.id) ?? node) }))
  return { ...(groupData ? { group_data: groupData } : {}), nodes }
}

/** 校验回执身份与 items，仅确认冻结卡片包；存活节点按 ID 回写版本，不吞掉期间的新编辑。 */
function confirmSavedBundles(flowId: string, operationId: string, nodeList: Array<{ nodeId: string; data: CardBundle }>, removeGroups: Array<{ id: string; version: number }>, receipt: CardReceipt): Map<string, number> {
  const baseline = getCachedCanvasGraph(flowId)
  if (!baseline) throw new Error('画布版本基线丢失')
  const previous = new Map(baseline.nodes.map(node => [node.id, node]))
  // 回执确认统一经过组根适配，避免协议组壳与内部图容器差异引起重复保存。
  const submitted = nodeList.flatMap(card => [...(card.data.group_data ? [groupDataToGraphNode(card.data.group_data)] : []), ...card.data.nodes])
  const submittedIds = new Set(submitted.map(node => node.id))
  const removed = new Set(removeGroups.map(group => group.id))
  const versions = new Map<string, number>()
  if (!receipt || receipt.flowId !== flowId || receipt.operationId !== operationId || !Array.isArray(receipt.items)) throw new Error('节点保存回执身份或 items 无效')
  for (const item of receipt.items) {
    if (!item || typeof item.nodeId !== 'string' || (!submittedIds.has(item.nodeId) && !removed.has(item.nodeId)) ||
      versions.has(item.nodeId) || !Number.isSafeInteger(item.version) || item.version < 0 ||
      typeof item.isDeleted !== 'boolean' || item.isDeleted !== removed.has(item.nodeId) ||
      (previous.has(item.nodeId) && item.version < readVersion(previous.get(item.nodeId)!))) {
      throw new Error('节点保存回执 ID、version 或 isDeleted 无效')
    }
    versions.set(item.nodeId, item.version)
  }
  for (const node of submitted) {
    const prior = previous.get(node.id)
    const membershipChanged = node.node_type === 'group' && stableStringify(baseline.nodes.filter(member => member.group_id === node.id).map(member => member.id)) !==
      stableStringify(submitted.filter(member => member.group_id === node.id).map(member => member.id))
    if ((!prior || contentChanged(prior, node) || membershipChanged) && !versions.has(node.id)) throw new Error(`节点保存回执缺少版本：${node.id}`)
  }
  // 仅用已发送的内容推进基线，绝不能用回执到达时的整张运行态图覆盖未提交编辑。
  const nodes = [...baseline.nodes.filter(node => !submittedIds.has(node.id) && !removed.has(node.id)),
    ...submitted.map(node => ({ ...node, version: versions.get(node.id) ?? readVersion(node) }))]
  commitServerFlowGraph(flowId, { ...baseline, nodes })
  const liveVersions = new Map([...versions].filter(([id]) => !removed.has(id)))
  useRFStore.getState().applyNodeVersions(flowId, liveVersions)
  return liveVersions
}

/** 按已读节点版本先删消失的节点；整组删除显式携带全部成员和策略。 */
async function deleteMissing(flowId: string, desired: CanvasGraph): Promise<void> {
  const baseline = getCachedCanvasGraph(flowId)
  if (!baseline) throw new Error('画布尚未加载，不能保存')
  const nextIds = new Set(desired.nodes.map(node => node.id))
  const removed = baseline.nodes.filter(node => !nextIds.has(node.id))
  if (!removed.length) return
  const fullGroups = removed.filter(node => node.node_type === 'group' && baseline.nodes.filter(member => member.group_id === node.id).every(member => !nextIds.has(member.id)))
  for (const group of fullGroups) {
    const members = baseline.nodes.filter(node => node.group_id === group.id)
    if (members.length + 1 > 100) throw new Error(`整组删除超过接口单次 100 节点限制：${group.id}`)
    const nodeIds = [group.id, ...members.map(node => node.id)]
    await submitOperation(flowId, { nodes: [group, ...members].map(node => ({ nodeId: node.id, version: readVersion(node) })), groupPolicy: 'delete-members' as const }, body => postFlowNodesDelete(flowId, body), receipt => commitDeletedNodes(flowId, nodeIds, receipt))
  }
  const handled = new Set(fullGroups.flatMap(group => [group.id, ...baseline.nodes.filter(node => node.group_id === group.id).map(node => node.id)]))
  const remaining = removed.filter(node => node.node_type !== 'group' && !handled.has(node.id))
  for (let index = 0; index < remaining.length; index += 100) {
    const currentById = new Map((getCachedCanvasGraph(flowId)?.nodes ?? baseline.nodes).map(node => [node.id, node]))
    const batch = remaining.slice(index, index + 100).filter(node => currentById.has(node.id))
    if (!batch.length) continue
    const affectedGroups = [...new Set(batch.map(node => currentById.get(node.id)?.group_id).filter((id): id is string => !!id && currentById.has(id)))]
      .map(id => ({ id, version: readVersion(currentById.get(id)!) }))
    await submitOperation(flowId, { nodes: batch.map(node => ({ nodeId: node.id, version: readVersion(currentById.get(node.id)!) })), ...(affectedGroups.length ? { affectedGroups } : {}) }, body => postFlowNodesDelete(flowId, body), receipt => commitDeletedNodes(flowId, batch.map(node => node.id), receipt))
  }
}

/** 只提交持久化内容不同的完整卡片包；每批成功后查询一次，再处理后续批次。 */
async function saveChangedBundles(flowId: string, desired: CanvasGraph): Promise<void> {
  const baseline = getCachedCanvasGraph(flowId)
  if (!baseline) throw new Error('画布尚未加载，不能保存')
  const pendingConnections = pendingConnectionSaves.get(flowId)
  const { changed, removedGroups } = planCardBundleChanges(flowId, baseline, desired)
  const removeGroups = removedGroups.map(group => ({ id: group.id, version: readVersion(group) }))
  for (let index = 0; index < changed.length; index += CARD_BUNDLE_LIMIT) {
    // 前一批回读可能刚发现后续卡已不可用，不能继续发送拆批前缓存的旧内容。
    if (index && excludeRejectedNodes(flowId, desired) !== desired) {
      throw new RecomputeAfterMissingNode('部分节点已不可用，请核对画布后重试')
    }
    const previous = new Map(getCachedCanvasGraph(flowId)!.nodes.map(node => [node.id, node]))
    const nodeList = structuredClone(changed.slice(index, index + CARD_BUNDLE_LIMIT).map(([nodeId, data]) => ({ nodeId, data: prepareBundle(data, previous) })))
    const removed = index === 0 ? removeGroups : []
    let receiptProcessed = false
    let receiptError: unknown
    let minimumVersions: ReadonlyMap<string, number> | undefined
    await submitOperation(flowId, { nodeList, ...(removed.length ? { removeGroups: removed } : {}) }, body => postFlowNodesSave(flowId, body), async (receipt, operationId) => {
      if (!receiptProcessed) {
        try { minimumVersions = confirmSavedBundles(flowId, operationId, nodeList, removed, receipt) }
        catch (error) { receiptError = error }
        receiptProcessed = true
      }
      try {
        await refreshWrittenFlow(flowId, minimumVersions)
        const nodes = getCachedCanvasGraph(flowId)!.nodes
        useRFStore.getState().applyNodeVersions(flowId, new Map(nodes.map(node => [node.id, readVersion(node)])))
      } catch (error) {
        // 回执和查询同时异常时不能宣称节点已确认，保留原事务，等待下次业务保存补查。
        if (receiptError) throw receiptError
        // 写入已经成功；版本回写不重复执行，下一次事件只补查，不再发送 save。
        throw new CanvasReadbackError(error, operationId, nodeList.map(card => card.nodeId))
      }
      if (receiptError) {
        // 异常回执不猜版本；单次查询已取得权威快照，释放事务并提示协议错误，避免重放成功写入。
        pendingWrites.delete(flowId)
        throw receiptError
      }
      // 回读中断后，下一次保存只会恢复确认回调，不再返回本轮循环。此处仅清除本批已确认的连接变更。
      for (const card of nodeList) {
        pendingConnections?.delete(card.nodeId)
        for (const node of card.data.nodes) pendingConnections?.delete(node.id)
      }
      if (pendingConnections?.size === 0) pendingConnectionSaves.delete(flowId)
    })
  }
}

/** 顺序确认未完成事务、删除、名称与卡片包；仅节点保存成功后跟随一次查询。 */
export async function saveCanvasCardBundles(flowId: string, desired: CanvasGraph) {
  const conflictedBaseline = conflictedFlows.get(flowId)
  if (conflictedBaseline) {
    if (getCachedCanvasGraph(flowId) === conflictedBaseline) {
      const error = new Error('画布版本已冲突，请重新进入画布核对后再编辑') as Error & { status: number }
      error.status = 409
      throw error
    }
    conflictedFlows.delete(flowId)
    pendingWrites.delete(flowId)
    pendingConnectionSaves.delete(flowId)
  }
  await pendingWrites.get(flowId)?.(desired)
  desired = excludeRejectedNodes(flowId, desired)
  await deleteMissing(flowId, desired)
  const baseline = getCachedCanvasGraph(flowId)
  if (!baseline) throw new Error('画布版本基线丢失')
  if (baseline.name !== desired.name) {
    // 只有上次删除后的画布版本未知；改名按自身需要读取，不由删除触发查询。
    const current = unknownFlowVersions.get(flowId) === baseline ? (await refreshWrittenFlow(flowId)).data.graph! : baseline
    await submitOperation(flowId, { version: Number(current.version ?? current.revision) + 1,
      name: desired.name }, body => putFlowMetadata(flowId, body), receipt => {
      commitServerFlowGraph(flowId, { ...current, name: desired.name, version: receipt.version, revision: receipt.version })
      unknownFlowVersions.delete(flowId)
    })
  }
  try {
    await saveChangedBundles(flowId, excludeRejectedNodes(flowId, desired))
  } catch (error) {
    // 仅在本轮已核实缺失时允许重算一次。后续再次冲突交给页面提示，避免无界重试。
    if (!(error instanceof RecomputeAfterMissingNode)) throw error
    await saveChangedBundles(flowId, excludeRejectedNodes(flowId, desired))
  }
  const saved = getCachedServerFlow(flowId)
  if (!saved) throw new Error('画布缓存尚未加载')
  return saved
}
