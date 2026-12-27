// 计算选区右侧起点和可连接来源，供拖线预览、新建菜单与正式写入共用。
import type { Edge, Node } from '@xyflow/react'
import type { CanvasConfigData } from '@/api/canvasConfig'
import { isCanvasConnectionAllowed, listVisibleCanvasNodeTypes } from './canvasConfigRuntime'
import { collectCanvasReachableIds } from './canvasConnections'
import { isCanvasUploadPlaceholder } from './import/canvasUploadPlaceholder'
import { getStaticTaskHandles } from './nodes/taskNodeHelpers'
import { getTaskNodeSchema, normalizeTaskNodeKind, type TaskNodeKind } from './nodes/taskNodeSchema'
import type { XY } from './utils/nodeBounds'
import { getSelectionLayout, type SelectionLayout } from './utils/groupFrame'

export type BatchDestination = { nodeId: string; handleId: string } | { kind: TaskNodeKind; position: XY }
export type BatchSelection = {
  ids: string[]
  anchor: XY
  sources: { id: string; kind: TaskNodeKind; handle: string }[]
}

// 真正提交连线时重新检查最新选区，防止沿用过期的连线来源。
export function getBatchSelection(nodes: Node[], config: CanvasConfigData): BatchSelection | null {
  return getBatchSelectionFromLayout(getSelectionLayout(nodes), config)
}

// 加号使用预览框右侧中点，多组即使框住了内部成员也只允许添加到会话。
export function getBatchSelectionFromLayout(layout: SelectionLayout | null, config: CanvasConfigData): BatchSelection | null {
  if (!layout || layout.slot === 'groups' || layout.rects.some(({ node }) => node.dragging)) return null
  const { rects, frame } = layout
  const tasks = rects.filter(({ node }) => node.type === 'taskNode')
  tasks.sort((a, b) => a.y - b.y || a.x - b.x)
  const sources = tasks.flatMap(({ node }) => {
    const kind = typeof node.data.kind === 'string' ? normalizeTaskNodeKind(node.data.kind) : undefined
    if (!kind || kind !== node.data.kind || node.connectable === false || isCanvasUploadPlaceholder(node)
      || !config.connection_rules.some(rule => rule.source === kind && rule.allowed === true)) return []
    const handle = getStaticTaskHandles(getTaskNodeSchema(kind).handles).sources[0]
    return handle ? [{ id: node.id, kind, handle: handle.id }] : []
  })
  if (!sources.length) return null
  return { ids: rects.map(({ node }) => node.id), anchor: { x: frame.x + frame.w, y: frame.y + frame.h / 2 }, sources }
}

// 同批边全部指向同一目标，新增边不会改变该目标可达的下游集合。新建目标没有旧入线或下游。
export function planBatchConnections(nodes: Node[], edges: Edge[], selection: BatchSelection,
  destination: BatchDestination, config: CanvasConfigData) {
  let kind: TaskNodeKind | undefined
  let excluded: Set<string> | undefined
  if ('nodeId' in destination) {
    const target = nodes.find(node => node.id === destination.nodeId)
    if (!target || target.selected || target.type !== 'taskNode' || target.connectable === false || isCanvasUploadPlaceholder(target)) return []
    kind = typeof target.data.kind === 'string' ? normalizeTaskNodeKind(target.data.kind) : undefined
    if (!kind || kind !== target.data.kind) return []
    excluded = collectCanvasReachableIds(nodes, edges, target.id)
    for (const edge of edges) if (edge.target === target.id) excluded.add(edge.source)
  } else {
    kind = listVisibleCanvasNodeTypes(config).find(type => type.id === destination.kind)?.id
  }
  if (!kind) return []
  const { targets } = getStaticTaskHandles(getTaskNodeSchema(kind).handles)
  return selection.sources.flatMap(source => {
    if (excluded?.has(source.id) || !isCanvasConnectionAllowed(source.kind, kind, config)) return []
    const input = 'handleId' in destination
      ? targets.find(handle => handle.id === destination.handleId)
      : targets.find(handle => handle.type === source.kind) ?? targets.find(handle => handle.type === 'any') ?? targets[0]
    return input ? [{ source: source.id, sourceHandle: source.handle, targetHandle: input.id, role: source.kind }] : []
  })
}
