// 标记上传及 Job 查询期间的展示占位，并在持久化边界排除占位及其临时连线。
import type { Edge, Node } from '@xyflow/react'

export const CANVAS_UPLOAD_PLACEHOLDER = '__canvasUploadPlaceholder'
// 记录上传占位的本地宽高，用于比例布局和标题；随占位排除保存并在正式节点替换时丢弃。
export const CANVAS_UPLOAD_MEDIA_SIZE = '__canvasUploadMediaSize'
// 仅用于上传占位标题，与申请使用相同的整数秒；不作为正式结果缺失时的回退。
export const CANVAS_UPLOAD_DURATION_SECONDS = '__canvasUploadDurationSeconds'
export const CANVAS_JOB_PLACEHOLDER = '__canvasJobPlaceholder'

/** 仅把画布上传过程中的显式占位标记视为非持久化节点。 */
export function isCanvasUploadPlaceholder(node: Node): boolean {
  return node.data?.[CANVAS_UPLOAD_PLACEHOLDER] === true || node.data?.[CANVAS_JOB_PLACEHOLDER] === true
}

/** 构建可保存的图快照，避免上传等待或失败占位阻塞其他画布编辑。 */
export function withoutCanvasUploadPlaceholders(graph: { nodes: Node[]; edges: Edge[] }): { nodes: Node[]; edges: Edge[] } {
  const placeholderIds = new Set(graph.nodes.filter(isCanvasUploadPlaceholder).map(node => node.id))
  if (!placeholderIds.size) return graph
  return {
    nodes: graph.nodes.filter(node => !placeholderIds.has(node.id)),
    edges: graph.edges.filter(edge => !placeholderIds.has(edge.source) && !placeholderIds.has(edge.target)),
  }
}
