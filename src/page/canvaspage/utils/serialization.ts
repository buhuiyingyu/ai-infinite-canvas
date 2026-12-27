// 读取画布图文档，统一清理缺失对端并按有效入线同步浏览器与原图引用。
import type { Edge, Node } from '@xyflow/react'
import { toReactFlowEdges, toReactFlowNodes, validateCanvasGraph, type CanvasGraph } from '../graphDocument'
import { collectCanvasConnections } from '../canvasConnections'

export type CanvasImportData = CanvasGraph

// 读取完整图并按有效入线同步两端；不修改输入、结果和原始响应，服务端视口不进入运行态。
export function readCanvasGraph(input: unknown): { nodes: Node[]; edges: Edge[] } {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('不是 canvas-graph v1 画布文档')
  const graph = input as CanvasGraph
  if (graph.format !== 'canvas-graph') throw new Error('不是 canvas-graph v1 画布文档')
  const errors = validateCanvasGraph(graph)
  if (errors.length) throw new Error(errors[0])
  const nodes = toReactFlowNodes(graph)
  const edges = toReactFlowEdges(graph)
  const connections = collectCanvasConnections(nodes, edges)
  return { nodes: nodes.map(node => {
    const value = connections.get(node.id)!
    return { ...node, data: { ...node.data, connections: value,
      graphNode: { ...(node.data.graphNode as CanvasGraph['nodes'][number]), connections: value } } }
  }), edges }
}

// 剪贴板可能包含其他格式，探测时用 null 表示不可作为画布导入。
export function extractCanvasGraph(input: unknown): ReturnType<typeof readCanvasGraph> | null {
  try { return readCanvasGraph(input) } catch { return null }
}
