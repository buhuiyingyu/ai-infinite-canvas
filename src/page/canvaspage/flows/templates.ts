// 应用本地画布模板，复用工作流导入的身份、分组、摆放和撤销事务。
import type { CanvasNodeInsertion } from '../canvasNodeFocus'
import type { Edge, Node } from '@xyflow/react'
import { useRFStore } from '@/stores/canvasStore'
import { fromReactFlowGraph } from '../graphDocument'

export type FlowData = { nodes: Node[]; edges: Edge[] }

const KEY = 'canvas-templates'

function readTemplates(): Record<string, FlowData> {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return {}
    return JSON.parse(raw)
  } catch {
    return {}
  }
}

// 按落点导入完整模板；保留组内相对坐标，明确落点原样保留，内部成员布局不变。
export function applyTemplateAt(name: string, pos: { x: number; y: number }, context: CanvasNodeInsertion = {}) {
  const tpl = readTemplates()[name]
  if (!tpl) return
  useRFStore.getState().importWorkflow(fromReactFlowGraph({ ...tpl, graphId: name, name,
    viewport: { x: 0, y: 0, zoom: 1 } }), pos, context)
}
