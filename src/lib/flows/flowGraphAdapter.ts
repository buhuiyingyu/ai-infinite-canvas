// 在服务端流程图与画布运行态之间转换，并缓存已校验的原始图。
import type { Edge, Node } from '@xyflow/react'
import type { FlowDto } from './flowTypes'
import type { FlowResponseDto } from '@/api/types'
import { createUuid } from '@/lib/uuid'
import { fromReactFlowGraph, validateCanvasGraph, type CanvasGraph } from '@/page/canvaspage/graphDocument'
import { readCanvasGraph } from '@/page/canvaspage/utils/serialization'
import { withoutCanvasUploadPlaceholders } from '@/page/canvaspage/import/canvasUploadPlaceholder'
import { sanitizeFlowValueForPersistence } from '@/page/canvaspage/utils/persistenceSanitizer'

type RawFlowDto = FlowResponseDto
const graphByFlowId = new Map<string, CanvasGraph>()

/** 读取此前校验过的原始画布图。 */
export function getCachedCanvasGraph(flowId: string | null | undefined): CanvasGraph | null {
  return flowId ? graphByFlowId.get(flowId) || null : null
}

/** 缓存与投影共用清理后的节点，避免悬空引用、单边记录及退役字段再次进入保存基线。 */
export function projectCanvasGraph(flowId: string, graph: CanvasGraph): { nodes: Node[]; edges: Edge[] } {
  try {
    const { nodes, edges } = readCanvasGraph(graph)
    graphByFlowId.set(flowId, { ...graph, nodes: nodes.map(node => node.data.graphNode as CanvasGraph['nodes'][number]) })
    return { nodes, edges }
  } catch (error) {
    throw new Error(`画布 ${flowId} 数据无效：${error instanceof Error ? error.message : '图文档无效'}`)
  }
}

// 读取画布接口时核对图结构与节点身份；原图与运行态均移除退役 Skill 和非协议文本编辑器字段。
export function normalizeGraphFlowDto(flow: RawFlowDto): FlowDto {
  const rawGraph = flow.data as CanvasGraph
  if (!rawGraph || rawGraph.format !== 'canvas-graph' || !Array.isArray(rawGraph.nodes)) {
    throw new Error(`画布 ${flow.id} 的数据格式不受支持`)
  }
  const projected = projectCanvasGraph(flow.id, rawGraph)
  return {
    ...flow,
    data: {
      nodes: projected.nodes,
      edges: projected.edges,
      sceneCreationProgress: rawGraph.sceneCreationProgress,
      graph: getCachedCanvasGraph(flow.id)!,
    },
  }
}

// 保存和清单确认共用同一份持久化投影，避免把上传占位、临时地址或展示数据当作用户编辑。
export function projectPersistedCanvas(input: { flowId: string; projectId: string; name: string; nodes: Node[]; edges: Edge[] }): CanvasGraph {
  const { nodes, edges } = withoutCanvasUploadPlaceholders(input)
  const graph = buildGraphForFlowSave({ ...input, nodes, edges })
  return sanitizeFlowValueForPersistence(graph, { stripBinaryUrls: true })
}

/** 基于运行态和已缓存的原图构建待保存图文档；视口只填充内部图结构，不取查询结果或运行态视角。 */
export function buildGraphForFlowSave(input: {
  flowId?: string
  projectId: string
  name: string
  nodes: Node[]
  edges: Edge[]
  viewport?: CanvasGraph['viewport'] | null
  sceneCreationProgress?: unknown
}): CanvasGraph {
  const previous = input.flowId ? graphByFlowId.get(input.flowId) : undefined
  const graph = fromReactFlowGraph({
    graphId: previous?.graphId || input.flowId || createUuid(),
    name: input.name,
    nodes: input.nodes,
    edges: input.edges,
    viewport: input.viewport || { x: 0, y: 0, zoom: 1 },
    previous,
  })
  if (input.sceneCreationProgress !== undefined) graph.sceneCreationProgress = input.sceneCreationProgress
  const errors = validateCanvasGraph(graph)
  if (errors.length) throw new Error(`画布数据无效：${errors[0]}`)
  return graph
}
