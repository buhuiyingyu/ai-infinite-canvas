// 提供节点动作的服务端请求封装。
import { request } from '@/api/client'
import type { CanvasGraph, GraphNode } from '@/page/canvaspage/graphDocument'

export type GraphActionResult = { node?: GraphNode; graph?: CanvasGraph }

// 提交节点动作及输入，返回服务端更新后的节点或画布。
export function executeGraphNodeAction(input: {
  graphId: string
  nodeId: string
  actionId: string
  inputs?: Record<string, unknown>
}): Promise<GraphActionResult> {
  const { graphId, nodeId, actionId, inputs } = input
  return request<GraphActionResult>({
    url: `/canvas-graphs/${encodeURIComponent(graphId)}/nodes/${encodeURIComponent(nodeId)}/actions/${encodeURIComponent(actionId)}`,
    method: 'POST',
    data: { inputs },
  })
}
