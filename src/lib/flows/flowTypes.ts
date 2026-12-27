// 定义画布页面使用的流程数据，区别于服务端原始图文档响应。
import type { Edge, Node } from '@xyflow/react'
import type { CanvasGraph } from '@/page/canvaspage/graphDocument'
import type { FlowResponseDto } from '@/api/types'

export type FlowDto = Omit<FlowResponseDto, 'data'> & {
  data: {
    nodes: Node[]
    edges: Edge[]
    sceneCreationProgress?: unknown
    graph?: CanvasGraph
  }
}
