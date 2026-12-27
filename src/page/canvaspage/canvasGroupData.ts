// 转换接口组根与内部图：组根没有 group_id，成员使用自身的 group_id 表示归属。
import type { CanvasGroupTemplate } from '@/api/canvasConfig'
import type { GraphNode } from './graphDocument'

export type CanvasGroupData = Omit<CanvasGroupTemplate, 'node_type' | 'kind' | 'position' | 'size'> & {
  [key: string]: unknown
  node_type: 'group'
  kind: 'group'
  position: GraphNode['position']
  size: GraphNode['size']
}

/** 将真实组根转为内部图；保留组壳附加字段，空业务容器仅满足浏览器图算法。 */
export function groupDataToGraphNode(group: CanvasGroupData): GraphNode {
  if (!group || typeof group.id !== 'string' || !group.id || Object.prototype.hasOwnProperty.call(group, 'group_id') ||
    group.node_type !== 'group' || group.kind !== 'group' || typeof group.name !== 'string' || typeof group.source !== 'string' ||
    !Number.isSafeInteger(group.version) || group.version < 0 ||
    ![group.position?.x, group.position?.y, group.size?.width, group.size?.height].every(value => typeof value === 'number' && Number.isFinite(value))) {
    throw new Error('画布组根身份、版本或布局无效')
  }
  return {
    ...group, position: { ...group.position }, size: { ...group.size },
    status: {}, connections: { incoming: [], outgoing: [] }, inputs: {}, content: { selected_result_id: null, results: [] },
  }
}

/** 还原完整组壳并移除内部空业务容器；仅布局、名称及版本按画布操作更新。 */
export function graphNodeToGroupData(node: GraphNode): CanvasGroupData {
  if (node.node_type !== 'group' || Object.prototype.hasOwnProperty.call(node, 'group_id') || typeof node.version !== 'number' || typeof node.source !== 'string') {
    throw new Error('内部组根数据无效')
  }
  const { status: _status, connections: _connections, inputs: _inputs, content: _content, ...fields } = node
  const group: CanvasGroupData = { ...fields, position: { ...node.position }, size: { ...node.size } } as CanvasGroupData
  groupDataToGraphNode(group)
  return group
}
