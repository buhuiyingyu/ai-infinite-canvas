// 保存和手动解组共用卡片包差量，确保迁出成员与组根能在一次请求中提交。
import type { CanvasGraph, GraphNode } from '@/page/canvaspage/graphDocument'
import type { Edge, Node } from '@xyflow/react'
import { getCachedCanvasGraph, projectPersistedCanvas } from './flowGraphAdapter'

export const CARD_BUNDLE_LIMIT = 100
export const pendingConnectionSaves = new Map<string, Set<string>>()
export type GraphBundle = { group_data?: GraphNode | null; nodes: GraphNode[] }

/** 对对象键排序后比较，避免接口字段顺序与浏览器构图顺序不同而误判更新。 */
export function stableStringify(value: unknown): string {
  // 递归保留数组顺序，仅规范对象键顺序和未定义字段。
  const canonicalize = (input: unknown): unknown => {
    if (Array.isArray(input)) return input.map(canonicalize)
    if (input && typeof input === 'object') return Object.fromEntries(Object.entries(input).filter(([, item]) => item !== undefined)
      .sort(([left], [right]) => left.localeCompare(right)).map(([key, item]) => [key, canonicalize(item)]))
    return input
  }
  return JSON.stringify(canonicalize(value))
}

/** 比较业务字段，不把版本变动当作新的编辑。 */
export function contentChanged(left: GraphNode, right: GraphNode): boolean {
  const { version: _leftVersion, ...leftContent } = left
  const { version: _rightVersion, ...rightContent } = right
  return stableStringify(leftContent) !== stableStringify(rightContent)
}

/** 将普通节点和一层组装为完整卡片包，保持组内成员在图中的顺序。 */
function bundleGraph(nodes: GraphNode[]): Map<string, GraphBundle> {
  const groups = new Map(nodes.filter(node => node.node_type === 'group').map(node => [node.id, node]))
  const bundles = new Map<string, GraphBundle>()
  for (const group of groups.values()) bundles.set(group.id, { group_data: group, nodes: [] })
  for (const node of nodes) {
    if (node.node_type === 'group') continue
    if (node.group_id) {
      const bundle = bundles.get(node.group_id)
      if (!bundle) throw new Error(`节点父组不存在：${node.id}`)
      bundle.nodes.push(node)
    } else bundles.set(node.id, { nodes: [node] })
  }
  for (const [id, bundle] of bundles) if (!bundle.nodes.length) throw new Error(`空组不能保存：${id}`)
  return bundles
}

// 比较完整卡片包，包含尚待补写连接的节点。整组删除在删除接口处理，无需迁出成员。
export function planCardBundleChanges(flowId: string, baseline: CanvasGraph, desired: CanvasGraph) {
  const oldBundles = bundleGraph(baseline.nodes)
  const nextBundles = bundleGraph(desired.nodes)
  const pendingConnections = pendingConnectionSaves.get(flowId)
  const changed = [...nextBundles].filter(([id, bundle]) => {
    const old = oldBundles.get(id)
    if (pendingConnections?.has(id) || bundle.nodes.some(node => pendingConnections?.has(node.id))) return true
    if (!old) return true
    return stableStringify(old.nodes.map(node => ({ ...node, version: null }))) !==
      stableStringify(bundle.nodes.map(node => ({ ...node, version: null }))) ||
      (!!old.group_data !== !!bundle.group_data) || (!!old.group_data && !!bundle.group_data && contentChanged(old.group_data, bundle.group_data))
  })
  const nextIds = new Set(desired.nodes.map(node => node.id))
  const removedGroups = [...oldBundles].flatMap(([id, bundle]) =>
    bundle.group_data && !nextBundles.has(id) && bundle.nodes.some(node => nextIds.has(node.id)) ? [bundle.group_data] : [])
  if (removedGroups.length && changed.length > CARD_BUNDLE_LIMIT) {
    throw new Error(`一次解组变更超过接口的 ${CARD_BUNDLE_LIMIT} 个卡片包上限`)
  }
  return { changed, removedGroups }
}

// 仅大画布需要投影。使用已加载的服务端基线，未持久化的新组不产生 removeGroups。
export function checkUngroupCapacity(flowId: string | null | undefined, projectId: string, nodes: Node[], edges: Edge[]) {
  if (!flowId || nodes.length <= CARD_BUNDLE_LIMIT) return
  const baseline = getCachedCanvasGraph(flowId)
  if (!baseline || !baseline.nodes.some(node => node.node_type === 'group')) return
  const desired = projectPersistedCanvas({ flowId, projectId, name: baseline.name, nodes, edges })
  planCardBundleChanges(flowId, baseline, desired)
}
