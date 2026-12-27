// 比较自动落位时与当前的清单节点，取消或拒绝保存时保护用户编辑。
import type { Node, Edge } from '@xyflow/react'

// 摘要包括输入、位置、分组和相邻连线；保存版本及选中态不构成用户内容修改。
export function fingerprint(node: Node, edges: Edge[]): string {
  const value = JSON.stringify([node.position, node.parentId, node.data.label, node.data.inputs,
    edges.filter(edge => edge.source === node.id || edge.target === node.id).map(edge => [edge.source, edge.target, edge.data])])
  let hash = 2166136261
  for (let i = 0; i < value.length; i++) hash = Math.imul(hash ^ value.charCodeAt(i), 16777619)
  return (hash >>> 0).toString(16)
}
