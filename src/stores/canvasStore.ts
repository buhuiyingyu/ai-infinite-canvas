// 管理画布图、编辑操作、运行状态及节点加载。
import { canvasCenter } from '@/page/canvaspage/canvasViewport'
import { placeNewCanvasNodes, placeConnectedCanvasNodes, positionAtCanvasHandle } from '@/page/canvaspage/canvasPlacement'
import { planGroupLayout, type GroupArrangeDirection } from '@/page/canvaspage/canvasGroupLayout'
import { getBatchSelection, planBatchConnections, type BatchDestination } from '@/page/canvaspage/canvasBatchConnections'
import { requestCanvasNodeFocus, captureCanvasInteraction, type CanvasNodeInsertion } from '@/page/canvaspage/canvasNodeFocus'
import { graphNodeToRuntimeData, toReactFlowNodes, toReactFlowEdges, validateCanvasNodes } from '@/page/canvaspage/graphDocument'
import type { GraphNode } from '@/page/canvaspage/graphDocument'
import { collectCanvasConnections, appendCanvasConnection, numberCanvasTargetEdges, removeCanvasConnections, maintainCanvasNodeConnections, syncCanvasNodeConnections, wouldCreateCanvasCycle } from '@/page/canvaspage/canvasConnections'
import { resumeCanvasJobs } from '@/page/canvaspage/runner/canvasJobs'
import { setJobSuppression } from '@/page/canvaspage/runner/canvasJobIntent'
import { createWithEqualityFn } from 'zustand/traditional'
import type { Edge, Node, OnConnect, OnEdgesChange, OnNodesChange, Connection } from '@xyflow/react'
import { addEdge, applyEdgeChanges, applyNodeChanges } from '@xyflow/react'
import { runNodeDagToTarget } from '@/page/canvaspage/runner/dag'
import { getTaskNodeCoreType, getTaskNodeSchema, normalizeTaskNodeKind } from '@/page/canvaspage/nodes/taskNodeSchema'
import { getStaticTaskHandles } from '@/page/canvaspage/nodes/taskNodeHelpers'
import { calculateGroupFrame, canGroupSelection, GROUP_PADDING } from '@/page/canvaspage/utils/groupFrame'
import { checkUngroupCapacity } from '@/lib/flows/cardBundleChanges'
import { toast } from '@/components/toast'
import { formatErrorMessage } from '@/page/canvaspage/utils/formatErrorMessage'
import { getNodeAbsPosition, getNodeAbsRect, getNodeSize, getRectBounds } from '@/page/canvaspage/utils/nodeBounds'
import { reconcileById } from '@/page/canvaspage/graphReconcile'
import {
    computeBalancedDagLayout, computeTurnAwareCanvasLayout, LAYOUT_GAP_X,
    LAYOUT_GAP_Y,
    readCanvasHarnessOrigin
} from '@aideaon/canvas-layout'
import type { NodeRect, XY } from '@/page/canvaspage/utils/nodeBounds'
import { estimateNodeRenderSize, getNodeRenderMetrics } from '@/page/canvaspage/nodeSizes'
import { getNodeProductionMeta } from '@/page/canvaspage/productionMeta'
import { isCanvasUploadPlaceholder } from '@/page/canvaspage/import/canvasUploadPlaceholder'
import { useUIStore } from '@/stores/uiStore'
import { readCanvasGraph, type CanvasImportData } from '@/page/canvaspage/utils/serialization'
import { reconcileTextNodePatch } from '@/page/canvaspage/nodes/taskNode/textNodeContent'
import { replaceNodePromptBindings } from '@/page/canvaspage/nodes/function/nodePromptReferences'
import type { CanvasGenerationNode } from '@/api/canvasGeneration'
import { useCanvasModelCatalogStore } from '@/stores/canvasModelCatalogStore'
import { buildTaskNodeDefaults, buildGroupNodeData, buildCanvasModelSelectionPatch, readCanvasNodeModel, isCanvasConnectionAllowed } from '@/page/canvaspage/canvasConfigRuntime'
import { hasCanvasNodeResult } from '@/page/canvaspage/canvasGenerationState'
import { getModelSelectionReason } from '@/lib/models/canvasModelAvailability'
import { getCanvasModelSettings, getCanvasParameterDefaults } from '@/lib/models/canvasModelCatalog'
import { createUuid } from '@/lib/uuid'
import { collectConnectedBlocks, placeOrganizeBlocks } from '@/page/canvaspage/canvasOrganizeLayout'

// 从本地运行态或当前持久化状态读取同一 Job 身份，不读取旧公共任务字段。
function readCanvasJobId(data: Record<string, unknown>): string | undefined {
  const graphNode = data.graphNode as GraphNode | undefined
  const jobId = data.jobId ?? graphNode?.status?.job_id
  return typeof jobId === 'string' && jobId ? jobId : undefined
}

// 删除前同步记录 Job 意图，避免在途查询或刷新恢复重新插入节点。
function suppressCanvasJob(data: Record<string, unknown>, projectId: string, flowId: string): void {
  const jobId = readCanvasJobId(data)
  if (typeof jobId === 'string' && jobId) setJobSuppression({ canvasProjectId: projectId, canvasFlowId: flowId }, jobId, true)
}

// 撤销或重做时按 Job 节点存在性更新删除意图，避免迟到查询恢复已撤销的新增节点。
function reconcileCanvasJobHistory(before: Node[], after: Node[], projectId: string, flowId: string): void {
  const previous = new Set(before.map(node => readCanvasJobId(node.data)).filter((id): id is string => Boolean(id)))
  const next = new Set(after.map(node => readCanvasJobId(node.data)).filter((id): id is string => Boolean(id)))
  for (const jobId of previous) if (!next.has(jobId)) setJobSuppression({ canvasProjectId: projectId, canvasFlowId: flowId }, jobId, true)
  for (const jobId of next) if (!previous.has(jobId)) setJobSuppression({ canvasProjectId: projectId, canvasFlowId: flowId }, jobId, false)
  if ([...next].some(jobId => !previous.has(jobId))) {
    // 待撤销／重做提交节点后续接已停止的查询，并再次复核所属画布。
    queueMicrotask(() => {
      const ui = useUIStore.getState()
      if (ui.currentProject?.id === projectId && ui.currentFlow.id === flowId && !ui.viewOnly) resumeCanvasJobs(projectId, flowId)
    })
  }
}

type CanvasNodeWithTransientFields = Node & {
  positionAbsolute?: unknown
  dragging?: unknown
}

type CanvasNodeWithParentFields = Node & {
  parentId?: unknown
  extent?: unknown
}

type CanvasNodeWithInternalSizeFields = Node & {
  width?: unknown
  height?: unknown
  measured?: unknown
}

// 复制生成新身份及版本、重映射内部引用，并清除执行身份，避免原任务回写删除副本。
function copyCanvasNodeData(node: Node, idMap: ReadonlyMap<string, string>): Record<string, unknown> {
  // 复制旧卡时不继承曾用于 Chat 自动回写的会话身份。
  const { museTaskId: _oldTaskId, museSessionId: _oldSessionId, jobId: _jobId, taskId: _taskId, videoTaskId: _videoTaskId, runToken: _runToken, generationError: _generationError, ...data } = node.data
  const raw = data.graphNode as GraphNode | undefined
  if (!raw) throw new Error(`复制节点缺少完整原始数据：${node.id}`)
  const connections = data.connections as GraphNode['connections']
  const copiedConnections = { ...connections,
    incoming: connections.incoming.map(ref => ({ ...ref, id: idMap.get(ref.id) ?? ref.id })),
    outgoing: connections.outgoing.map(ref => ({ ...ref, id: idMap.get(ref.id) ?? ref.id })),
  }
  const inputs = structuredClone(data.inputs) as GraphNode['inputs']
  if (Array.isArray(inputs.media_inputs)) inputs.media_inputs = inputs.media_inputs.map(ref => ({ ...ref, id: idMap.get(ref.id) ?? ref.id }))
  return { ...data, version: 0, status: data.status === 'queued' || data.status === 'running' ? 'idle' : data.status, inputs, connections: copiedConnections,
    graphNode: { ...structuredClone(raw), id: idMap.get(node.id)!, version: 0,
      ...(raw.node_type === 'group' ? {} : { status: { ...raw.status, job_id: null,
        state: raw.status.state === 'queued' || raw.status.state === 'generating' ? 'idle' : raw.status.state } }),
      ...(raw.node_type === 'group' ? {} : { group_id: node.parentId ? idMap.get(node.parentId) ?? null : null }) } }
}

type CanvasConnectionWithStyleFields = Connection & {
  animated?: unknown
  type?: unknown
}

type CanvasLoadLayoutMode = 'preserve' | 'overlapOnly' | 'dagReflow'

// 手动移动和自动布局都丢弃旧的绝对坐标与拖拽标记，保留尺寸和缩放状态。
function stripNodePositionInternals(node: Node): Node {
  if (!('positionAbsolute' in node) && !('dragging' in node)) return node
  const { positionAbsolute: _positionAbsolute, dragging: _dragging, ...rest } = node as CanvasNodeWithTransientFields
  return rest
}

// 读取可选节点的数据记录，非对象和数组均按空记录处理。
function readNodeDataRecord(node: Node | null | undefined): Record<string, unknown> {
  return getRecordValue(node?.data)
}

function stripNodeInternalSizeFields(node: Node): Node {
  const {
    width: _internalWidth,
    height: _internalHeight,
    measured: _internalMeasured,
    ...rest
  } = node as CanvasNodeWithInternalSizeFields
  return rest
}

type RFState = {
  nodes: Node[]
  edges: Edge[]
  nextGroupId: number
  lastGroupArrangeDirection: GroupArrangeDirection
  deferredGraphEdit: number
  onNodesChange: OnNodesChange
  onEdgesChange: OnEdgesChange
  onConnect: OnConnect
  connectSelection: (selectionIds: string[], destination: BatchDestination) => number
  addNode: (type: string, label?: string, extra?: Record<string, unknown>, reservedId?: string) => void
  // 清空当前图与分组序号，任务节点身份始终由 UUID 生成。
  reset: () => void
  load: (data: { nodes: Node[]; edges: Edge[] } | null, options?: { layout?: CanvasLoadLayoutMode; history?: 'push' | 'preserve' }) => void
  removeSelected: () => void
  disconnectSelection: (direction: 'incoming' | 'outgoing') => boolean
  updateNodeLabel: (id: string, label: string) => void
  updateNodeData: (id: string, patch: Record<string, unknown>, options?: { deferAutoSave?: boolean; preserveHistory?: boolean }) => void
  appendImportedNodes: (nodes: Node[], connections?: Connection[], context?: CanvasNodeInsertion) => void
  connectUploadPlaceholderToNode: (sourceId: string, targetId: string) => void
  replaceUploadPlaceholderWithServerNode: (placeholderId: string, serverNode: Node) => void
  replaceNodeFromServer: (node: GraphNode) => void
  patchNodeDataWithoutHistory: (id: string, patch: Record<string, unknown>) => void
  applyNodeVersions: (flowId: string, versions: ReadonlyMap<string, number>) => void
  copySelected: () => void
  duplicateSelected: () => void
  regenerateNode: (id: string) => string
  createVideoDownstream: (id: string, capability: 'video_edit' | 'video_extension') => void
  clipboard: { nodes: Node[]; edges: Edge[] } | null
  // history
  historyPast: { nodes: Node[]; edges: Edge[] }[]
  historyFuture: { nodes: Node[]; edges: Edge[] }[]
  undo: () => void
  redo: () => void
  // 节点与依赖图的远程任务执行。
  runSelected: () => Promise<void>
  setNodeStatus: (id: string, status: 'idle'|'queued'|'running'|'success'|'error', patch?: Record<string, unknown>) => void
  appendLog: (id: string, line: string) => void
  beginRunToken: (id: string) => string
  endRunToken: (id: string) => void
  isCanceled: (id: string, runToken?: string | null) => boolean
  deleteNode: (id: string) => void
  deleteEdge: (id: string) => void
  reorderEdgeForTarget: (edgeId: string, direction: 'left' | 'right') => void
  // 粘贴创建独立身份，保留完整数据；先生成全部 ID，避免子节点先出现时丢失父组。
  pasteFromClipboardAt: (pos: { x: number; y: number }) => void
  // 导入保留媒体内容，但清除原会话任务绑定与执行状态。
  importWorkflow: (workflowData: CanvasImportData | null | undefined, position?: { x: number; y: number }, context?: CanvasNodeInsertion) => void
  selectAll: () => void
  clearSelection: () => void
  selectOnlyNode: (id: string) => void
  invertSelection: () => void
  // group actions (parentId-based model)
  addGroupForSelection: (name?: string) => void
  createGroupForNodeIds: (nodeIds: string[], name?: string, options?: { preserveLayout?: boolean }) => string | null
  fitGroupToChildren: (groupId: string, nodeIds?: string[]) => void
  renameGroup: (id: string, name: string) => void
  ungroupGroupNode: (id: string) => void
  arrangeGroupChildren: (groupId: string, direction: GroupArrangeDirection, nodeIds?: string[]) => void
  arrangeGroupChildrenByLastDirection: (groupId: string, nodeIds?: string[]) => void
  formatTree: () => void
  autoLayoutAllDagVertical: () => void
  autoLayoutForParent: (parentId: string|null) => void
}

function createRandomId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

/** 为手动创建和复制的任务节点生成安全 UUID；无随机字节能力时直接报错。 */
function genNodeId(): string {
  return createUuid()
}

function genRunToken(): string {
  return createRandomId('run')
}

function cloneGraph(nodes: Node[], edges: Edge[]) {
  const snapshot = { nodes, edges }
  if (typeof structuredClone === 'function') {
    return structuredClone(snapshot) as { nodes: Node[]; edges: Edge[] }
  }
  return JSON.parse(JSON.stringify(snapshot)) as { nodes: Node[]; edges: Edge[] }
}

const GRAPH_HISTORY_LIMIT = 50

// 仅追加操作前的图快照，是否保留重做分支由编辑、加载或重做入口分别决定。
function appendUndoSnapshot({ nodes, edges, historyPast }: Pick<RFState, 'nodes' | 'edges' | 'historyPast'>) {
  return [...historyPast, cloneGraph(nodes, edges)].slice(-GRAPH_HISTORY_LIMIT)
}

function computeNextGroupId(nodes: Node[]): number {
  let maxId = 0
  for (const node of nodes) {
    if (!node || node.type !== 'groupNode') continue
    const rawId = typeof node.id === 'string' ? node.id : ''
    const match = /^g(\d+)$/.exec(rawId)
    if (!match) continue
    const value = Number.parseInt(match[1], 10)
    if (Number.isFinite(value)) maxId = Math.max(maxId, value)
  }
  return maxId + 1
}


function getNodeDataRecord(node: Node): Record<string, unknown> {
  return node.data && typeof node.data === 'object' ? node.data as Record<string, unknown> : {}
}

function getRecordValue(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {}
}

function getTaskNodeHandles(node: Node): { targets: Set<string>; sources: Set<string> } | null {
  if (!node) return null
  const data = (node as { data?: Record<string, unknown> }).data
  if (node.type !== 'taskNode') return null
  const kind = typeof data?.kind === 'string' ? data.kind : null
  const schema = getTaskNodeSchema(kind)
  const handles = schema.handles
  if (!handles || (typeof handles === 'object' && 'dynamic' in handles && handles.dynamic)) {
    return null
  }
  const targets = Array.isArray(handles.targets) ? handles.targets : []
  const sources = Array.isArray(handles.sources) ? handles.sources : []
  const targetIds = new Set<string>(targets.map((h) => String(h.id || '').trim()).filter(Boolean))
  const sourceIds = new Set<string>(sources.map((h) => String(h.id || '').trim()).filter(Boolean))
  const defaultInputType = String(targets[0]?.type || 'any').trim() || 'any'
  const defaultOutputType = String(sources[0]?.type || 'any').trim() || 'any'
  targetIds.add(`in-${defaultInputType}-wide`)
  sourceIds.add(`out-${defaultOutputType}-wide`)
  return { targets: targetIds, sources: sourceIds }
}

// 只核对节点和端口，加载已有画布时保留抽帧等不允许手动新建的连线。
function sanitizeEdgesForNodes(nodes: Node[], edges: Edge[]): Edge[] {
  const nodeById = new Map(nodes.map((node) => [node.id, node] as const))
  return (Array.isArray(edges) ? edges : []).filter((edge) => {
    const sourceNode = nodeById.get(edge.source)
    const targetNode = nodeById.get(edge.target)
    if (!sourceNode || !targetNode) return false
    const sourceHandle = typeof edge.sourceHandle === 'string' ? edge.sourceHandle.trim() : ''
    const targetHandle = typeof edge.targetHandle === 'string' ? edge.targetHandle.trim() : ''
    const sourceKnown = getTaskNodeHandles(sourceNode)
    const targetKnown = getTaskNodeHandles(targetNode)
    if (sourceHandle && sourceKnown && !sourceKnown.sources.has(sourceHandle)) return false
    if (targetHandle && targetKnown && !targetKnown.targets.has(targetHandle)) return false
    return true
  })
}

// 按实际节点类型校验连线，区分常规操作、自动接入新目标和上传占位预览。
function canAddCanvasEdge(nodes: Node[], existing: Edge[], edge: Edge, mode: 'standard' | 'newTarget' | 'uploadPreview' = 'standard'): boolean {
  const config = useCanvasModelCatalogStore.getState().config
  if (!config) return false
  const source = nodes.find(node => node.id === edge.source)
  const target = nodes.find(node => node.id === edge.target)
  if (!source || !target || (isCanvasUploadPlaceholder(source) && mode !== 'uploadPreview') || isCanvasUploadPlaceholder(target)) return false
  if (typeof source?.data.kind !== 'string' || typeof target?.data.kind !== 'string') return false
  // 抽帧图片自动继承来源视频，只放宽类型方向，重复、环路和端口仍须校验。
  const videoToNewImage = mode === 'newTarget' && source.data.kind === 'video' && target.data.kind === 'image'
  return (videoToNewImage || isCanvasConnectionAllowed(source.data.kind, target.data.kind, config))
    && !existing.some(other => other.source === edge.source && other.target === edge.target)
    && !wouldCreateCanvasCycle(nodes, existing, edge.source, edge.target)
    && sanitizeEdgesForNodes(nodes, [edge]).length === 1
}

// 导入前校验整张画布并将父组排在成员之前，错误包含失效的节点和引用。
export function sanitizeGraphForCanvas(input: CanvasImportData | null | undefined): { nodes: Node[]; edges: Edge[] } {
  const extracted = readCanvasGraph(input)
  return { nodes: ensureParentFirstOrder(extracted.nodes), edges: extracted.edges }
}

type TreeLayoutPoint = { x: number; y: number }
type TreeLayoutSize = { w: number; h: number }

function isSameLayoutPosition(current: Node['position'] | undefined, next: TreeLayoutPoint): boolean {
  const currentX = Number(current?.x ?? 0)
  const currentY = Number(current?.y ?? 0)
  return Math.abs(currentX - next.x) <= 1 && Math.abs(currentY - next.y) <= 1
}

/** 组归属和包围布局同时考虑媒体可见尺寸与显式尺寸；不读取 DOM 测量。 */
function getNodeSizeForGroupLayout(node: Node): TreeLayoutSize {
  const metrics = node.type === 'taskNode'
    ? getNodeRenderMetrics({ kind: typeof node.data.kind === 'string' ? node.data.kind : '', data: node.data })
    : null
  const persisted = node.data.persistedSize as GraphNode['size'] | undefined
    ?? (node.data.graphNode as GraphNode | undefined)?.size
  const style = node.type === 'groupNode'
    ? { ...persisted, ...node.style }
    : { ...node.style, ...persisted }
  const stored = getNodeSize({ ...node, measured: undefined, width: undefined, height: undefined, style })
  // 当前结果可使图片／视频比协议占位更高；显式放大过的尺寸仍需保留。
  return metrics && metrics.mediaHeight !== null
    ? { w: Math.max(stored.w, metrics.w), h: Math.max(stored.h, metrics.h) }
    : stored
}

// 仅取当前组归属，空白 parentId 不指向任何组。
function getNodeParentId(node: Node): string | null {
  return readStringField(node.parentId) || null
}

// 取父级坐标系中的节点外框，显式排列使用实测尺寸，常规包围保留持久化尺寸规则。
function getGroupMemberRect(node: Node, useRenderedSize: boolean): NodeRect {
  const { w, h } = useRenderedSize ? getNodeSize(node) : getNodeSizeForGroupLayout(node)
  return { x: node.position?.x ?? 0, y: node.position?.y ?? 0, w, h }
}

// 按画布中的组顺序收集直属成员，嵌套组参与原点补偿，但不作为普通卡片排列。
function collectGroupMembers(nodes: Node[], groupIds?: ReadonlySet<string>) {
  const groups = new Map<string, { group: Node; children: Node[] }>()
  for (const group of nodes) {
    if (group.type === 'groupNode' && (!groupIds || groupIds.has(group.id))) {
      groups.set(group.id, { group, children: [] })
    }
  }
  if (groups.size) {
    for (const node of nodes) {
      const parentId = getNodeParentId(node)
      if (parentId) groups.get(parentId)?.children.push(node)
    }
  }
  return groups.values()
}

// 按指定方向排列单组。全画布整理传入 null，所有组共用一次成员索引和位置回写。
function arrangeGroupChildrenInNodes(
  nodes: Node[],
  edges: Edge[],
  groupId: string | null,
  direction: GroupArrangeDirection,
  nodeIds?: string[],
): Node[] {
  const updates = new Map<string, Node>()
  const groups = collectGroupMembers(nodes, groupId === null ? undefined : new Set([groupId]))
  let frameChanged = false
  for (const { group, children } of groups) {
    const members = children.filter(node => node.type !== 'groupNode')
    if (members.length < 2) continue
    const layout = planGroupLayout(members, edges, direction, GROUP_PADDING, nodeIds)
    if (!layout.size) continue

    // 已排列成员复用本次测量。局部整理时其余普通成员仍参与包围，避免组框截断未选节点。
    const rects = members.map(node => {
      const rect = layout.get(node.id)
      if (!rect) return getGroupMemberRect(node, true)
      updates.set(node.id, { ...stripNodePositionInternals(node), position: { x: rect.x, y: rect.y } })
      return rect
    })
    // 先前处理的父组或子组可能已调整相对位置，后续组框应读取最新坐标。
    const currentGroup = updates.get(group.id) ?? group
    const currentChildren = children.map(node => updates.get(node.id) ?? node)
    if (updateGroupFrame(updates, currentGroup, currentChildren, rects, 'fit')) frameChanged = true
  }
  if (!updates.size) return nodes
  const arranged = nodes.map(node => updates.get(node.id) ?? node)
  return frameChanged ? ensureParentFirstOrder(arranged) : arranged
}

function normalizeNodeParentId(node: Node): Node {
  const nodeWithParent = node as CanvasNodeWithParentFields
  const rawParentId = typeof nodeWithParent.parentId === 'string' ? nodeWithParent.parentId : null
  const resolved = (rawParentId || '').trim()

  const shouldNormalizeParentId = rawParentId != null && rawParentId !== resolved
  const shouldDropEmptyParentId = rawParentId != null && !resolved

  if (!shouldNormalizeParentId && !shouldDropEmptyParentId) return node

  const { parentId: _existingParentId, ...rest } = nodeWithParent
  return resolved ? ({ ...rest, parentId: resolved } as Node) : (rest as Node)
}

function ensureParentFirstOrder(nodes: Node[]): Node[] {
  const byId = new Map(nodes.map((n) => [n.id, n] as const))
  const visiting = new Set<string>()
  const visited = new Set<string>()
  const ordered: Node[] = []

  const visit = (node: Node) => {
    if (visited.has(node.id)) return
    if (visiting.has(node.id)) {
      visited.add(node.id)
      ordered.push(node)
      return
    }
    visiting.add(node.id)
    const pid = getNodeParentId(node)
    if (pid && pid !== node.id) {
      const parent = byId.get(pid)
      if (parent) visit(parent)
    }
    visiting.delete(node.id)
    if (!visited.has(node.id)) {
      visited.add(node.id)
      ordered.push(node)
    }
  }

  for (const node of nodes) visit(node)
  return ordered
}

function readStringField(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function readParentNodeId(node: Node): string {
  const candidate = node as { parentId?: unknown; parentNode?: unknown }
  return readStringField(candidate.parentId) || readStringField(candidate.parentNode)
}

// 全局新增仅以当前可见中心定位，明确节点关系由对应入口传入。
export function computeContextAwarePosition(_nodes: Node[], preferredSize?: { w: number; h: number }): XY {
  return canvasCenter(preferredSize)
}

// 计算导入根节点的可见范围，忽略无效坐标。
function getRootImportBounds(nodes: Node[]): NodeRect | null {
  const roots = nodes.filter((node) => !getNodeParentId(node))
  const targets = roots.length ? roots : nodes
  if (!targets.length) return null

  const rects = targets
    .map((node) => {
      const x = Number(node.position?.x ?? 0)
      const y = Number(node.position?.y ?? 0)
      const size = getNodeSize(node)
      if (!Number.isFinite(x) || !Number.isFinite(y)) return null
      return { x, y, w: size.w, h: size.h }
    })
    .filter((rect): rect is NodeRect => Boolean(rect))

  if (!rects.length) return null

  const { x, y, w, h } = getRectBounds(rects)
  return { x, y, w: Math.max(0, w), h: Math.max(0, h) }
}

function rectsOverlap(a: NodeRect, b: NodeRect, padding: number): boolean {
  return !(
    a.x + a.w + padding <= b.x ||
    b.x + b.w + padding <= a.x ||
    a.y + a.h + padding <= b.y ||
    b.y + b.h + padding <= a.y
  )
}

// --- Generic flow-aware sibling layout (no-overlap + symmetric, see docs/canvas-no-overlap-layout.md) ---

export type LayoutScope =
  | { kind: 'topLevel' }
  | { kind: 'group'; groupId: string }

const TOP_LEVEL_GAP_MAIN = 64
const TOP_LEVEL_GAP_PERP = 48
const GROUP_INNER_GAP = 16

function findTopLevelAncestor(
  node: Node,
  nodesById: Map<string, Node>,
): Node | null {
  let cur: Node | undefined = node
  const visited = new Set<string>()
  while (cur) {
    if (visited.has(cur.id)) return null
    visited.add(cur.id)
    const pid = readParentNodeId(cur)
    if (!pid) return cur
    const parent = nodesById.get(pid)
    if (!parent) return cur
    cur = parent
  }
  return null
}

// 沿连线方向避让同层节点，顶层以组为单位，组内使用成员相对坐标。
export function relayoutSiblingsAlongFlow(
  nodes: Node[],
  edges: Edge[],
  scope: LayoutScope,
): Node[] {
  const nodesById = new Map(nodes.map((n) => [n.id, n] as const))

  const siblings: Node[] = scope.kind === 'topLevel'
    ? nodes.filter(
        (n) => !readParentNodeId(n) && (n.type === 'groupNode' || n.type === 'taskNode'),
      )
    : nodes.filter(n => readParentNodeId(n) === scope.groupId && n.type !== 'groupNode')
  if (siblings.length < 2) return nodes

  type Box = { id: string; x: number; y: number; w: number; h: number }
  const boxes: Box[] = siblings.map((n) => {
    const pos = scope.kind === 'topLevel'
      ? getNodeAbsPosition(n, nodesById)
      : { x: Number(n.position?.x ?? 0), y: Number(n.position?.y ?? 0) }
    const size = getNodeSize(n)
    return { id: n.id, x: pos.x, y: pos.y, w: size.w, h: size.h }
  })

  // Preserve user intent: if no two siblings overlap, return unchanged.
  let hasOverlap = false
  for (let i = 0; i < boxes.length && !hasOverlap; i += 1) {
    for (let j = i + 1; j < boxes.length; j += 1) {
      if (rectsOverlap(boxes[i], boxes[j], 0)) {
        hasOverlap = true
        break
      }
    }
  }
  if (!hasOverlap) return nodes

  // Map every node id (including descendants) to its sibling box id within the current scope.
  const idToSibling = new Map<string, string>()
  if (scope.kind === 'topLevel') {
    const siblingIds = new Set(boxes.map((b) => b.id))
    for (const n of nodes) {
      const top = findTopLevelAncestor(n, nodesById)
      if (top && siblingIds.has(top.id)) idToSibling.set(n.id, top.id)
    }
  } else {
    for (const b of boxes) idToSibling.set(b.id, b.id)
  }

  // Build sibling-level DAG from edges.
  const adj = new Map<string, Set<string>>()
  const inDeg = new Map<string, number>()
  for (const b of boxes) {
    adj.set(b.id, new Set())
    inDeg.set(b.id, 0)
  }
  for (const e of edges) {
    const s = idToSibling.get(String(e.source ?? ''))
    const t = idToSibling.get(String(e.target ?? ''))
    if (!s || !t || s === t) continue
    if (!adj.has(s) || !adj.has(t)) continue
    if (adj.get(s)!.has(t)) continue
    adj.get(s)!.add(t)
    inDeg.set(t, (inDeg.get(t) ?? 0) + 1)
  }

  // Determine flow axis from edge-direction sums (default x when no edges).
  const center = new Map<string, { cx: number; cy: number }>()
  for (const b of boxes) center.set(b.id, { cx: b.x + b.w / 2, cy: b.y + b.h / 2 })
  let dxSum = 0
  let dySum = 0
  for (const [u, vs] of adj) {
    const c1 = center.get(u)!
    for (const v of vs) {
      const c2 = center.get(v)!
      dxSum += c2.cx - c1.cx
      dySum += c2.cy - c1.cy
    }
  }
  const axis: 'x' | 'y' = Math.abs(dxSum) >= Math.abs(dySum) ? 'x' : 'y'

  // Longest-path topological rank via Kahn.
  const rank = new Map<string, number>()
  for (const b of boxes) rank.set(b.id, 0)
  const indegMut = new Map(inDeg)
  const queue: string[] = []
  for (const [id, d] of indegMut) if (d === 0) queue.push(id)
  let qi = 0
  while (qi < queue.length) {
    const u = queue[qi++]
    const ru = rank.get(u) ?? 0
    for (const v of adj.get(u) ?? []) {
      if (ru + 1 > (rank.get(v) ?? 0)) rank.set(v, ru + 1)
      const d = (indegMut.get(v) ?? 0) - 1
      indegMut.set(v, d)
      if (d === 0) queue.push(v)
    }
  }

  // Bucket into rank lanes; sort within rank by perp-axis position then id (idempotent).
  const lanes = new Map<number, Box[]>()
  for (const b of boxes) {
    const r = rank.get(b.id) ?? 0
    const arr = lanes.get(r) ?? []
    arr.push(b)
    lanes.set(r, arr)
  }
  const sortedRanks = Array.from(lanes.keys()).sort((a, b) => a - b)
  const perpKey: 'x' | 'y' = axis === 'x' ? 'y' : 'x'
  for (const r of sortedRanks) {
    lanes.get(r)!.sort((a, b) => {
      const ap = a[perpKey]
      const bp = b[perpKey]
      if (Math.abs(ap - bp) > 0.5) return ap - bp
      return a.id.localeCompare(b.id)
    })
  }

  const gapMain = scope.kind === 'topLevel' ? TOP_LEVEL_GAP_MAIN : GROUP_INNER_GAP
  const gapPerp = scope.kind === 'topLevel' ? TOP_LEVEL_GAP_PERP : GROUP_INNER_GAP

  // Per-rank extents.
  const rankMainExtent = new Map<number, number>() // max along main axis within rank
  const rankPerpExtent = new Map<number, number>() // total along perp axis (with gaps)
  for (const r of sortedRanks) {
    const items = lanes.get(r)!
    let maxMain = 0
    let totalPerp = 0
    items.forEach((it, idx) => {
      const main = axis === 'x' ? it.w : it.h
      const perp = axis === 'x' ? it.h : it.w
      if (main > maxMain) maxMain = main
      totalPerp += perp + (idx > 0 ? gapPerp : 0)
    })
    rankMainExtent.set(r, maxMain)
    rankPerpExtent.set(r, totalPerp)
  }
  const maxPerp = Math.max(0, ...rankPerpExtent.values())

  // Origin: preserve overall bbox top-left for top-level; honor group padding for group scope.
  let originMain: number
  let originPerp: number
  if (scope.kind === 'group') {
    originMain = GROUP_PADDING
    originPerp = GROUP_PADDING
  } else {
    let minX = Number.POSITIVE_INFINITY
    let minY = Number.POSITIVE_INFINITY
    for (const b of boxes) {
      if (b.x < minX) minX = b.x
      if (b.y < minY) minY = b.y
    }
    if (!Number.isFinite(minX)) minX = 0
    if (!Number.isFinite(minY)) minY = 0
    originMain = axis === 'x' ? minX : minY
    originPerp = axis === 'x' ? minY : minX
  }

  // Place each rank along main axis; center perp around shared midline.
  const placed = new Map<string, { x: number; y: number }>()
  let mainCursor = originMain
  for (const r of sortedRanks) {
    const items = lanes.get(r)!
    const totalPerp = rankPerpExtent.get(r) ?? 0
    let perpCursor = originPerp + (maxPerp - totalPerp) / 2
    const rankMain = rankMainExtent.get(r) ?? 0
    for (const it of items) {
      const main = axis === 'x' ? it.w : it.h
      const perp = axis === 'x' ? it.h : it.w
      // Center each box along main axis within its rank lane.
      const mainOffset = (rankMain - main) / 2
      if (axis === 'x') {
        placed.set(it.id, { x: mainCursor + mainOffset, y: perpCursor })
      } else {
        placed.set(it.id, { x: perpCursor, y: mainCursor + mainOffset })
      }
      perpCursor += perp + gapPerp
    }
    mainCursor += rankMain + gapMain
  }

  return nodes.map((n) => {
    const next = placed.get(n.id)
    if (!next) return n
    const cur = { x: Number(n.position?.x ?? 0), y: Number(n.position?.y ?? 0) }
    if (Math.abs(cur.x - next.x) < 0.5 && Math.abs(cur.y - next.y) < 0.5) return n
    return { ...stripNodePositionInternals(n), position: { x: next.x, y: next.y } }
  })
}

/** 拖动结束后先按可见外框判断是否完全离开原组，再按既有中心规则选择目标组。 */
function applyGroupMembershipOnDragStop(nodes: Node[], movedNodeIds: Set<string>): Node[] {
  if (!movedNodeIds.size) return nodes

  const groupNodes = nodes.filter(node => node.type === 'groupNode')
  if (!groupNodes.length) return nodes
  const nodesById = new Map(nodes.map(n => [n.id, n] as const))
  const groupRects = new Map<string, NodeRect & { id: string; area: number }>()
  for (const group of groupNodes) {
    const { x, y } = getNodeAbsPosition(group, nodesById)
    const { w, h } = getNodeSizeForGroupLayout(group)
    if (![x, y, w, h].every(Number.isFinite) || w <= 0 || h <= 0) continue
    groupRects.set(group.id, { id: group.id, x, y, w, h, area: w * h })
  }
  if (!groupRects.size) return nodes

  /** 新入组仍按成员协议外框中心判断，不让展示尺寸变化误选目标组。 */
  const isCenterInside = (cx: number, cy: number, group: NodeRect) => {
    const epsilon = 2
    const left = group.x - epsilon
    const top = group.y - epsilon
    const right = group.x + group.w + epsilon
    const bottom = group.y + group.h + epsilon
    if (![cx, cy, left, top, right, bottom].every(Number.isFinite)) return false
    return cx >= left && cx <= right && cy >= top && cy <= bottom
  }

  const updates = new Map<string, Node>()
  for (const nodeId of movedNodeIds) {
    const node = nodesById.get(nodeId)
    if (!node) continue
    if (node.type === 'groupNode') continue

    const currentParent = getNodeParentId(node)
    const currentGroup = currentParent ? groupRects.get(currentParent) : undefined
    const visibleRect = currentGroup ? getNodeAbsRect(node, nodesById) : null
    // 用本次拖拽前的组框判断；只要卡片仍有面积重叠，就不能提前解组或跨组。
    const overlapsCurrentGroup = Boolean(currentGroup && visibleRect && (
      ![visibleRect.x, visibleRect.y, visibleRect.w, visibleRect.h].every(Number.isFinite)
      || visibleRect.w <= 0 || visibleRect.h <= 0
      || (visibleRect.x < currentGroup.x + currentGroup.w && visibleRect.x + visibleRect.w > currentGroup.x
        && visibleRect.y < currentGroup.y + currentGroup.h && visibleRect.y + visibleRect.h > currentGroup.y)
    ))

    let bestGroupId: string | null = overlapsCurrentGroup ? currentParent : null
    let bestArea = Number.POSITIVE_INFINITY
    if (!overlapsCurrentGroup) {
      // 同一成员的绝对中心不随候选组变化，多组重叠时仍优先面积更小的组。
      const pos = getNodeAbsPosition(node, nodesById)
      const { w, h } = getNodeSizeForGroupLayout(node)
      const cx = pos.x + w / 2
      const cy = pos.y + h / 2
      for (const group of groupRects.values()) {
        // 已完全离开的原组不能再按旧协议中心点把成员吸回去。
        if (group.id === node.id || group.id === currentParent) continue
        if (!isCenterInside(cx, cy, group)) continue
        if (bestGroupId === null || group.area < bestArea || (group.area === bestArea && group.id < bestGroupId)) {
          bestGroupId = group.id
          bestArea = group.area
        }
      }
    }

	    const nextParent = bestGroupId
	    const shouldStripExtent = (node as CanvasNodeWithParentFields).extent != null

    if (nextParent === currentParent && !shouldStripExtent) continue

    const cleanNode = stripNodePositionInternals(normalizeNodeParentId(node))
    const absPos = getNodeAbsPosition(node, nodesById)

    if (!nextParent) {
      updates.set(nodeId, {
        ...cleanNode,
        parentId: undefined,
        extent: undefined,
        position: { x: absPos.x, y: absPos.y },
      })
      continue
    }

    const groupAbs = groupRects.get(nextParent)
    if (!groupAbs) continue
    updates.set(nodeId, {
      ...cleanNode,
      parentId: nextParent,
      extent: undefined,
      position: { x: absPos.x - groupAbs.x, y: absPos.y - groupAbs.y },
    })
  }

  if (!updates.size) return nodes
  return ensureParentFirstOrder(nodes.map((n) => updates.get(n.id) || n))
}

// 清理节点或边的选中态，未选中的对象保持原引用。
function deselectItems<T extends Node | Edge>(items: T[]): T[] {
  return items.some(item => item.selected) ? items.map(item => item.selected ? { ...item, selected: false } : item) : items
}

/** 仅解除组归属，按操作前的坐标还原直属成员位置，选区由调用方处理。 */
function ungroupNodesInGraph(nodes: Node[], groupId: string): Node[] {
  const nodesById = new Map(nodes.map((node) => [node.id, node] as const))
  return nodes.flatMap((node) => {
    if (node.id === groupId) return []
    const parentId = getNodeParentId(node)
    if (parentId !== groupId) return [node]

    const absPos = getNodeAbsPosition(node, nodesById)
    const normalized = stripNodePositionInternals(normalizeNodeParentId(node))
    return [enforceNodeSelectability({
      ...normalized,
      parentId: undefined,
      extent: undefined,
      position: { x: absPos.x, y: absPos.y },
    } as Node)]
  })
}

/** 仅检查本次编辑影响的组，避免改写加载或撤销恢复的存量画布。 */
function dissolveSmallAffectedGroups(nodes: Node[], groupIds: Set<string>): Node[] {
  let nextNodes = nodes
  for (const groupId of groupIds) {
    if (!nextNodes.some((node) => node.id === groupId && node.type === 'groupNode')) continue
    if (nextNodes.filter((node) => getNodeParentId(node) === groupId).length > 1) continue
    nextNodes = ungroupNodesInGraph(nextNodes, groupId)
  }
  return nextNodes === nodes ? nodes : ensureParentFirstOrder(nextNodes)
}

// 加载时仅消除组内同一行的水平重叠，不重新分列或改变原有纵坐标。
function resolveIntraGroupOverlaps(nodes: Node[]): Node[] {
  const GAP = 12
  const updates = new Map<string, XY>()
  for (const { children } of collectGroupMembers(nodes)) {
    const sorted = children.filter(node => node.type !== 'groupNode')
    if (sorted.length < 2) continue

    // 纵坐标与行首相差不足 40 的成员视为同一行。
    sorted.sort((a, b) => {
      const ay = Number(a.position?.y ?? 0)
      const by = Number(b.position?.y ?? 0)
      if (Math.abs(ay - by) > 1) return ay - by
      return (Number(a.position?.x ?? 0)) - (Number(b.position?.x ?? 0))
    })

    const rows: Node[][] = []
    for (const node of sorted) {
      const ny = Number(node.position?.y ?? 0)
      const lastRow = rows[rows.length - 1]
      if (lastRow && Math.abs(ny - Number(lastRow[0].position?.y ?? 0)) < 40) {
        lastRow.push(node)
      } else {
        rows.push([node])
      }
    }

    for (const row of rows) {
      row.sort((a, b) => (Number(a.position?.x ?? 0)) - (Number(b.position?.x ?? 0)))
      if (row.length < 2) continue
      let cursor = Number(row[0].position?.x ?? 0)
      for (const node of row) {
        const nodeX = Number(node.position?.x ?? 0)
        const resolvedX = Math.max(nodeX, cursor)
        if (Math.abs(resolvedX - nodeX) > 0.5) {
          updates.set(node.id, { x: resolvedX, y: Number(node.position?.y ?? 0) })
        }
        const size = getNodeSize(node)
        cursor = resolvedX + size.w + GAP
      }
    }
  }
  if (!updates.size) return nodes
  return nodes.map(node => {
    const position = updates.get(node.id)
    return position ? { ...stripNodePositionInternals(node), position } : node
  })
}

// 按成员外框收紧或仅扩展组框。原点移动时补偿全部直属成员，包括未参与测量的成员。
function updateGroupFrame(
  updates: Map<string, Node>,
  group: Node,
  children: Node[],
  rects: NodeRect[],
  mode: 'fit' | 'contain',
): boolean {
  const frame = calculateGroupFrame(rects)
  if (!frame) return false
  const { w: currentW, h: currentH } = getNodeSizeForGroupLayout(group)
  const groupX = group.position?.x ?? 0
  const groupY = group.position?.y ?? 0
  const left = groupX + frame.x
  const top = groupY + frame.y
  const x = mode === 'contain' ? Math.min(groupX, left) : left
  const y = mode === 'contain' ? Math.min(groupY, top) : top
  const width = mode === 'contain' ? Math.max(groupX + currentW, left + frame.w) - x : frame.w
  const height = mode === 'contain' ? Math.max(groupY + currentH, top + frame.h) - y : frame.h
  const dx = x - groupX
  const dy = y - groupY
  const moved = Math.abs(dx) > 0.1 || Math.abs(dy) > 0.1
  const resized = Math.abs(width - currentW) > 0.1 || Math.abs(height - currentH) > 0.1
  if (!moved && !resized) return false

  updates.set(group.id, {
    ...stripNodePositionInternals(updates.get(group.id) ?? group),
    position: { x, y },
    width,
    height,
    style: { ...group.style, width, height },
  })
  if (moved) {
    for (const child of children) {
      updates.set(child.id, {
        ...stripNodePositionInternals(updates.get(child.id) ?? child),
        position: { x: (child.position?.x ?? 0) - dx, y: (child.position?.y ?? 0) - dy },
      })
    }
  }
  return true
}

// 调整指定组。拖动结束可按可见外框重算，加载和普通更新仍按协议及媒体尺寸计算。
export function autoFitGroupNodes(nodes: Node[], groupIds?: ReadonlySet<string>, mode: 'fit' | 'contain' = 'fit', useRenderedSize = false): Node[] {
  const updates = new Map<string, Node>()
  for (const { group, children } of collectGroupMembers(nodes, groupIds)) {
    const rects = children.map(child => getGroupMemberRect(child, useRenderedSize))
    updateGroupFrame(updates, group, children, rects, mode)
  }
  return updates.size ? nodes.map(node => updates.get(node.id) ?? node) : nodes
}

// 单独收紧一个组时仅测量指定成员的可见尺寸，保留父节点在前的顺序。
function autoFitSingleGroupNode(nodes: Node[], groupId: string, childIds?: Set<string>): Node[] {
  const group = nodes.find(node => node.id === groupId && node.type === 'groupNode')
  if (!group) return nodes
  const children = nodes.filter(node => getNodeParentId(node) === groupId)
  const measured = childIds ? children.filter(node => childIds.has(node.id)) : children
  const rects = measured.map(node => getGroupMemberRect(node, true))
  const updates = new Map<string, Node>()
  if (!updateGroupFrame(updates, group, children, rects, 'fit')) return nodes
  return ensureParentFirstOrder(nodes.map(node => updates.get(node.id) ?? node))
}

// 两种建组入口共用组框测量、组根创建与成员相对定位，只允许至少两个未入组的普通节点。
function createGroupInNodes(
  nodes: Node[],
  nextGroupId: number,
  target: { source: 'selection' } | { source: 'ids'; nodeIds: string[]; preserveLayout?: boolean },
  name?: string,
): { nodes: Node[]; nextGroupId: number; groupId: string | null } {
  const groupTemplate = useCanvasModelCatalogStore.getState().templates?.templates.group.group_data
  if (!groupTemplate) return { nodes, nextGroupId, groupId: null }

  const requestedIds = target.source === 'ids'
    ? new Set(target.nodeIds.map(id => String(id || '').trim()).filter(Boolean))
    : null
  const targetNodes = nodes.filter(node => requestedIds
    ? node.type !== 'groupNode' && requestedIds.has(node.id)
    : node.selected)
  if (!canGroupSelection(targetNodes)) {
    return { nodes, nextGroupId, groupId: null }
  }

  const nodesById = new Map(nodes.map((node) => [node.id, node] as const))

  // 建组沿用框选可见尺寸，媒体结果尺寸缺失时仍能包住已加载的图片。
  const targetAbsById = new Map(targetNodes.map(node => [node.id, getNodeAbsRect(node, nodesById)]))

  const frame = calculateGroupFrame(Array.from(targetAbsById.values()))
  if (!frame) return { nodes, nextGroupId, groupId: null }

  const groupId = createUuid()

  const { x: groupAbsX, y: groupAbsY, w: groupWidth, h: groupHeight } = frame
  const groupLabel = typeof name === 'string' && name.trim() ? name.trim() : `组 ${nextGroupId}`

  const groupNode = enforceNodeSelectability({
    id: groupId,
    type: 'groupNode',
    position: { x: groupAbsX, y: groupAbsY },
    draggable: true,
    selectable: true,
    focusable: true,
    data: buildGroupNodeData(groupTemplate, groupId, groupLabel, { x: groupAbsX, y: groupAbsY }, { width: groupWidth, height: groupHeight }),
    selected: target.source === 'selection',
    style: {
      width: groupWidth,
      height: groupHeight,
    },
  } as Node)

  const nextNodes = nodes.map((node) => {
    const box = targetAbsById.get(node.id)
    if (!box) {
      // 框选建组后只选中新组，按 ID 建组保留无关节点的选中状态。
      return target.source === 'selection' && node.selected ? { ...node, selected: false } : node
    }
    const normalized = stripNodePositionInternals(normalizeNodeParentId(node))
    return enforceNodeSelectability({
      ...normalized,
      parentId: groupId,
      extent: undefined,
      selected: false,
      position: {
        x: box.x - groupAbsX,
        y: box.y - groupAbsY,
      },
    } as Node)
  })

  const firstSelectedIndex = nodes.findIndex(node => (requestedIds ?? targetAbsById).has(node.id))
  const insertIndex = firstSelectedIndex >= 0 ? firstSelectedIndex : 0
  const nextNodesWithGroup = [
    ...nextNodes.slice(0, insertIndex),
    groupNode,
    ...nextNodes.slice(insertIndex),
  ]
  const nextNodesRaw = ensureParentFirstOrder(nextNodesWithGroup)
  const arrangedNodes = target.source === 'ids' && target.preserveLayout === false
    ? arrangeGroupChildrenInNodes(nextNodesRaw, [], groupId, 'grid')
    : nextNodesRaw

  return {
    nodes: arrangedNodes,
    nextGroupId: nextGroupId + 1,
    groupId,
  }
}

// 计算同层节点的 DAG 位置；显式整理使用实际组外框并让来源和结果遵循连线方向。
function computeTreeLayout(
  nodesInScope: Node[],
  edgesInScope: Edge[],
  gapX: number,
  gapY: number,
  organize = false,
): { positions: Map<string, TreeLayoutPoint>; sizes: Map<string, TreeLayoutSize> } {
  const degreeById = computeLayoutDegrees(nodesInScope, edgesInScope)
  const roleById = new Map<string, string>()
  const layoutNodes = nodesInScope.map((node) => {
    const degree = degreeById.get(node.id) ?? { incoming: 0, outgoing: 0 }
    const role = organize && degree.incoming > 0 && degree.outgoing === 0 ? 'output'
      : organize && degree.incoming === 0 && degree.outgoing > 0 ? 'source'
      : organize && degree.incoming > 0 && degree.outgoing > 0 ? 'process'
      : inferNodeLayoutRole(node, degree)
    roleById.set(node.id, role)
    return {
      id: node.id,
      family: getNodeLayoutFamily(node),
      role,
      order: inferNodeLayoutOrder(node),
      group: inferNodeLayoutGroup(node),
      weight: inferNodeLayoutWeight(node),
      locked: !organize && isNodeLayoutLocked(node),
      position: {
        x: Number(node.position?.x ?? 0),
        y: Number(node.position?.y ?? 0),
      },
      size: organize && node.type === 'groupNode' ? getNodeSizeForGroupLayout(node) : getNodeSize(node),
      origin: readCanvasHarnessOrigin(readNodeDataRecord(node).canvasOrigin),
    }
  })
  const nodeById = new Map(nodesInScope.map((node) => [node.id, node] as const))
  const layoutEdges = edgesInScope.map((edge) => ({
    source: edge.source,
    target: edge.target,
    // 一键整理的所有连线都确定左右层级；普通布局仍沿用关系权重。
    weight: organize ? 1 : inferEdgeLayoutWeight(edge, nodeById, roleById),
  }))
  return organize
    ? computeBalancedDagLayout(layoutNodes, layoutEdges, { gapX, gapY })
    : computeTurnAwareCanvasLayout(layoutNodes, layoutEdges, { gapX, gapY })
}

// 一键整理先排组内宫格，再把顶层组和普通节点按连线分块并逐行放置。
function organizeCanvasNodes(nodes: Node[], edges: Edge[]): { nodes: Node[]; changed: boolean } {
  const arranged = arrangeGroupChildrenInNodes(nodes, edges, null, 'grid')
  const topNodes = arranged.filter((node) => !getNodeParentId(node))
    .sort((a, b) => a.position.y - b.position.y || a.position.x - b.position.x || a.id.localeCompare(b.id))
  if (!topNodes.length) return { nodes: arranged, changed: arranged !== nodes }

  const byId = new Map(arranged.map((node) => [node.id, node] as const))
  const topIdByNode = new Map(arranged.map((node) => [node.id, findTopLevelAncestor(node, byId)?.id ?? node.id] as const))
  const topIds = new Set(topNodes.map((node) => node.id))
  // 组内连线留在组里；跨组连线折叠到顶层组，才能正确识别关联块。
  const topEdges = edges.flatMap((edge) => {
    const source = topIdByNode.get(edge.source)
    const target = topIdByNode.get(edge.target)
    return source && target && source !== target && topIds.has(source) && topIds.has(target)
      ? [{ ...edge, source, target }]
      : []
  })
  const blocks = collectConnectedBlocks(topNodes.map((node) => node.id), topEdges)
  const topNodeById = new Map(topNodes.map((node) => [node.id, node] as const))
  const blockLayouts = blocks.map((ids, index) => {
    const members = ids.map((id) => topNodeById.get(id)!).filter(Boolean)
    const memberIds = new Set(ids)
    const blockEdges = topEdges.filter((edge) => memberIds.has(edge.source) && memberIds.has(edge.target))
    // 整理是显式操作；块内重新排布所有节点，避免旧锁定坐标撑大块外框。
    const { positions, sizes } = computeTreeLayout(members, blockEdges, LAYOUT_GAP_X, LAYOUT_GAP_Y, true)
    const minX = Math.min(...members.map((node) => positions.get(node.id)?.x ?? node.position.x))
    const minY = Math.min(...members.map((node) => positions.get(node.id)?.y ?? node.position.y))
    const maxX = Math.max(...members.map((node) => (positions.get(node.id)?.x ?? node.position.x) + (sizes.get(node.id)?.w ?? 0)))
    const maxY = Math.max(...members.map((node) => (positions.get(node.id)?.y ?? node.position.y) + (sizes.get(node.id)?.h ?? 0)))
    return { id: String(index), ids, positions, minX, minY, width: maxX - minX, height: maxY - minY }
  })
  const start = { x: Math.min(...topNodes.map((node) => node.position.x)), y: Math.min(...topNodes.map((node) => node.position.y)) }
  const blockPositions = placeOrganizeBlocks(blockLayouts, start)
  const nextById = new Map<string, Node>()
  for (const block of blockLayouts) {
    const origin = blockPositions.get(block.id)!
    for (const id of block.ids) {
      const node = topNodeById.get(id)!
      const position = block.positions.get(id) ?? node.position
      const next = { x: origin.x + position.x - block.minX, y: origin.y + position.y - block.minY }
      if (Math.abs(node.position.x - next.x) <= 0.01 && Math.abs(node.position.y - next.y) <= 0.01) continue
      nextById.set(id, { ...stripNodePositionInternals(node), position: next })
    }
  }
  const originalById = new Map(nodes.map((node) => [node.id, node] as const))
  const groupChanged = arranged.some((node) => {
    const original = originalById.get(node.id)
    if (!original || !isSameLayoutPosition(original.position, node.position)) return true
    if (node.type !== 'groupNode' || node === original) return false
    const size = getNodeSizeForGroupLayout(node)
    const previous = getNodeSizeForGroupLayout(original)
    return size.w !== previous.w || size.h !== previous.h
  })
  return {
    nodes: nextById.size ? arranged.map((node) => nextById.get(node.id) ?? node) : arranged,
    changed: groupChanged || nextById.size > 0,
  }
}

function getNodeLayoutFamily(node: Node): string {
  if (node.type !== 'taskNode') return 'other'
  const data = readNodeDataRecord(node)
  const kind = normalizeTaskNodeKind(typeof data.kind === 'string' ? data.kind : null)
  const coreType = kind ? getTaskNodeCoreType(kind) : null
  return coreType === 'text' || coreType === 'image' || coreType === 'video' ? coreType : 'other'
}

function computeLayoutDegrees(nodes: Node[], edges: Edge[]): Map<string, { incoming: number; outgoing: number }> {
  const result = new Map<string, { incoming: number; outgoing: number }>(
    nodes.map((node) => [node.id, { incoming: 0, outgoing: 0 }])
  )
  for (const edge of edges) {
    const source = result.get(edge.source)
    const target = result.get(edge.target)
    if (!source || !target || edge.source === edge.target) continue
    source.outgoing += 1
    target.incoming += 1
  }
  return result
}

function readLayoutNumber(value: unknown): number | undefined {
  const numeric = Number(value)
  return Number.isFinite(numeric) ? numeric : undefined
}

function readLayoutString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

function inferNaturalOrderFromText(value: unknown): number | undefined {
  const text = typeof value === 'string' ? value : ''
  if (!text) return undefined
  const match = /(?:^|[^\d])(\d{1,5})(?!\d)/.exec(text)
  if (!match) return undefined
  const parsed = Number.parseInt(match[1], 10)
  return Number.isFinite(parsed) ? parsed : undefined
}

function inferNodeLayoutOrder(node: Node): number | undefined {
  const data = readNodeDataRecord(node)
  return (
    readLayoutNumber(data.layoutOrder) ??
    readLayoutNumber(data.order) ??
    inferNaturalOrderFromText(data.label) ??
    inferNaturalOrderFromText(node.id)
  )
}

function inferNodeLayoutGroup(node: Node): string | undefined {
  const data = readNodeDataRecord(node)
  return (
    readLayoutString(data.layoutGroup) ??
    readLayoutString(data.branchGroupId) ??
    readLayoutString(data.experimentGroupId) ??
    readLayoutString(data.workflowStage)
  )
}

function inferNodeLayoutWeight(node: Node): number | undefined {
  const data = readNodeDataRecord(node)
  return readLayoutNumber(data.layoutWeight)
}

function isNodeLayoutLocked(node: Node): boolean {
  const data = readNodeDataRecord(node)
  return data.layoutLocked === true || data.locked === true
}

// 结合显式角色、可见尺寸及连线度数推断节点的布局角色。
function inferNodeLayoutRole(node: Node, degree: { incoming: number; outgoing: number }): string {
  const data = readNodeDataRecord(node)
  const explicit = readLayoutString(data.layoutRole)
  if (explicit) return explicit

  const family = getNodeLayoutFamily(node)
  const size = getNodeSize(node)
  const productionLayer = getNodeProductionMeta({ type: node.type, data }).productionLayer
  const isLargeText = size.h >= 520 || size.w >= 560
  if (
    family === 'text' &&
    (productionLayer === 'evidence' ||
      isLargeText ||
      (productionLayer === 'constraints' && degree.outgoing === 0))
  ) {
    return 'note'
  }

  if (degree.incoming === 0 && degree.outgoing > 0) return 'source'
  if (degree.incoming > 0 && degree.outgoing === 0) return 'output'
  if (degree.incoming > 0 && degree.outgoing > 0) return 'process'
  return family === 'text' ? 'note' : 'process'
}

function inferEdgeLayoutWeight(edge: Edge, nodeById: Map<string, Node>, roleById: Map<string, string>): number {
  const data = edge.data && typeof edge.data === 'object' ? edge.data as Record<string, unknown> : {}
  const explicit = readLayoutNumber(data.layoutWeight)
  if (explicit != null) return Math.max(0, explicit)
  if (data.relationshipKind === 'reference') return 0.2
  if (data.relationshipKind === 'primary' || data.relationshipKind === 'aggregation') return 1

  const source = nodeById.get(edge.source)
  const target = nodeById.get(edge.target)
  if (!source || !target) return 1
  const sourceRole = roleById.get(source.id)
  const sourceFamily = getNodeLayoutFamily(source)
  const targetFamily = getNodeLayoutFamily(target)

  if (sourceRole === 'note' && (targetFamily === 'image' || targetFamily === 'video')) return 0.35
  if (sourceFamily === 'text' && (targetFamily === 'image' || targetFamily === 'video')) return 0.75
  return 1
}

// 按父组分别执行 DAG 排版，供显式整理与加载重排共用，返回位置更新后的节点和变更标记。
function applyDagTreeLayout(
  nodes: Node[],
  edges: Edge[],
  gapX = LAYOUT_GAP_X,
  gapY = LAYOUT_GAP_Y,
): { nodes: Node[]; changed: boolean } {
  const byParent = new Map<string, Node[]>()
  nodes.forEach((n) => {
    const p = getNodeParentId(n) || ''
    if (!byParent.has(p)) byParent.set(p, [])
    byParent.get(p)!.push(n)
  })
  const updated = [...nodes]
  const indexById = new Map(updated.map((node, index) => [node.id, index] as const))
  let changed = false
  byParent.forEach((nodesInParent) => {
    const idSet = new Set(nodesInParent.map((n) => n.id))
    const edgesInScope = edges.filter((e) => idSet.has(e.source) && idSet.has(e.target))
    const { positions } = computeTreeLayout(nodesInParent, edgesInScope, gapX, gapY)
    nodesInParent.forEach((n) => {
      const next = positions.get(n.id)
      if (!next) return
      const i = indexById.get(n.id) ?? -1
      if (i < 0) return
      if (isSameLayoutPosition(updated[i].position, next)) return
      const rest = stripNodePositionInternals(updated[i])
      updated[i] = { ...rest, position: { x: next.x, y: next.y } }
      changed = true
    })
  })
  return { nodes: updated, changed }
}

// 更新任务节点展示约束；媒体由实际内容按阶段测量，避免显式外框锁住提交或完成态。
function enforceNodeSelectability(node: Node): Node {
  if (node.type !== 'taskNode') return node
  const data = getNodeDataRecord(node)
  const kind = typeof data.kind === 'string' ? data.kind.trim() : ''
  if (!kind) return node
  const size = getNodeRenderMetrics({ kind, data, size: { width: node.width ?? node.style?.width, height: node.height ?? node.style?.height } })
  const height = size.autoHeight ? undefined : size.h
  const width = size.autoWidth ? undefined : size.w
  node = { ...node, width, height, style: { ...node.style, width, height } }
  return node
}

// 同一次拖动只在开始时记入历史，连续位置变化不重算组框。
const activeDragNodeIds = new Set<string>()

// 选中组壳时把直属成员计入选区，单独选中成员时不扩展到同组其他节点。
export function getSelectedNodeIds(nodes: Node[]): Set<string> {
  const ids = new Set(nodes.filter(node => node.selected).map(node => node.id))
  if (ids.size) {
    for (const node of nodes) if (node.parentId && ids.has(node.parentId)) ids.add(node.id)
  }
  return ids
}

// 冻结可复制选区、组成员和内部边，单独复制组成员时转换为画布绝对坐标。
function getSelectedClipboard(s: Pick<RFState, 'nodes' | 'edges'>): RFState['clipboard'] {
  const selectedIds = getSelectedNodeIds(s.nodes)
  const byId = new Map(s.nodes.map(node => [node.id, node]))
  const selected = s.nodes.filter(node => !isCanvasUploadPlaceholder(node) && selectedIds.has(node.id))
  if (!selected.length) return null
  const ids = new Set(selected.map(node => node.id))
  const nodes = selected.map(node => node.parentId && !ids.has(node.parentId)
    ? { ...node, parentId: undefined, position: getNodeAbsPosition(node, byId) } : node)
  const edges = s.edges.filter(edge => ids.has(edge.source) && ids.has(edge.target))
  return cloneGraph(nodes, edges)
}

type GraphCopyTarget =
  | { source: 'paste'; position: XY }
  | { source: 'duplicate' }
  | { source: 'workflow'; position?: XY; context: CanvasNodeInsertion }

// 粘贴、副本和工作流导入共用批次落点与身份重建。整批先分配 ID，保证组和内部引用都能映射。
function insertGraphCopy(s: RFState, graph: RFState['clipboard'], target: GraphCopyTarget): Partial<RFState> {
  if (!graph?.nodes.length) return {}
  const bounds = getRootImportBounds(graph.nodes)
  let position: XY
  if (target.source === 'duplicate') {
    if (!bounds) return {}
    position = { x: bounds.x + bounds.w + 32, y: bounds.y }
  } else {
    position = target.position || computeContextAwarePosition(s.nodes, bounds ? { w: bounds.w, h: bounds.h } : undefined)
  }
  const shift = { x: position.x - (bounds?.x ?? 0), y: position.y - (bounds?.y ?? 0) }
  const workflow = target.source === 'workflow'
  const idMap = new Map(graph.nodes.map(node => [node.id, genNodeId()]))
  const newNodes = graph.nodes.map(node => {
    const upgraded = normalizeNodeParentId(node)
    const oldParentId = getNodeParentId(upgraded)
    const parentId = oldParentId ? idMap.get(oldParentId) : undefined
    const point = upgraded.position
    if (!Number.isFinite(point?.x) || !Number.isFinite(point?.y)) {
      throw new Error(workflow ? '导入节点缺少坐标' : '复制节点缺少坐标')
    }
    // 组内成员跟随新组根平移，不能再叠加一次画布偏移。
    return enforceNodeSelectability({
      ...upgraded,
      id: idMap.get(node.id)!,
      data: copyCanvasNodeData(upgraded, idMap),
      parentId,
      selected: false,
      ...(workflow ? { dragging: false } : {}),
      position: parentId
        ? { x: point.x, y: point.y }
        : { x: point.x + shift.x, y: point.y + shift.y },
    })
  })
  const newEdges = graph.edges.map(edge => {
    const source = idMap.get(edge.source)!
    const targetId = idMap.get(edge.target)!
    return {
      ...edge,
      id: `${source}-${targetId}-${Math.random().toString(36).slice(2, 6)}`,
      source,
      target: targetId,
      selected: false,
      ...(workflow ? { animated: false } : {}),
    }
  })

  // 异步导入等待期间如有新交互，保留用户当前选区；只有无落点的导入需要自动避让。
  const context = workflow ? target.context : undefined
  const selectNew = context?.interactionVersion === undefined || context.interactionVersion === captureCanvasInteraction()
  const placed = placeNewCanvasNodes(s.nodes, selectNew ? newNodes.map(node => ({ ...node, selected: true })) : newNodes,
    { mode: workflow && !target.position ? 'auto' : 'exact' })
  const existing = selectNew ? s.nodes.map(node => node.selected ? { ...node, selected: false } : node) : s.nodes
  const nextNodes = ensureParentFirstOrder([...existing, ...placed])
  requestCanvasNodeFocus(newNodes.map(node => node.id), context)
  return {
    nodes: nextNodes,
    edges: [...s.edges, ...newEdges],
    ...(workflow ? { nextGroupId: Math.max(s.nextGroupId, computeNextGroupId(nextNodes)) } : {}),
    historyPast: appendUndoSnapshot(s),
    historyFuture: [],
  }
}

// 手动编辑与运行回写共用正文同步和浅比较，只有手动编辑需要将任务类型规范化。
function applyNodeDataPatch(nodes: Node[], id: string, patch: Record<string, unknown>, source: 'edit' | 'runtime') {
  if (!patch || typeof patch !== 'object') return
  const index = nodes.findIndex(node => node.id === id)
  if (index < 0) return
  const original = nodes[index]
  const normalized = { ...patch }
  if (source === 'edit' && original.type === 'taskNode' && typeof normalized.kind === 'string') {
    normalized.kind = getTaskNodeSchema(normalized.kind).kind
  }
  const current = getNodeDataRecord(original)
  // 图片反推、姿态编辑只写入整段纯文本。编辑器已携带成对的 inputs，运行回执也不应在此清理。
  if (source === 'edit' && typeof normalized.prompt === 'string' && normalized.inputs === undefined && current.inputs) {
    const inputs = current.inputs as Partial<CanvasGenerationNode['inputs']>
    if (inputs.media_inputs?.length || inputs.skill_refs?.length) {
      normalized.inputs = { ...inputs, prompt: normalized.prompt, ...replaceNodePromptBindings(inputs.media_inputs, inputs.skill_refs) }
    }
  }
  const changes = reconcileTextNodePatch(current, normalized)
  // 浅合并不会移除原字段。仅比较补丁键，新增值为 undefined 的字段也属于变更。
  const changed = Object.keys(changes).some(key =>
    !Object.prototype.propertyIsEnumerable.call(current, key) || !Object.is(current[key], changes[key]),
  )
  if (!changed) return

  const updated = { ...original, data: { ...current, ...changes } }
  const nextNodes = nodes.slice()
  nextNodes[index] = updated
  const connectionsUnchanged = updated.data.connections === original.data.connections
    && isCanvasUploadPlaceholder(updated) === isCanvasUploadPlaceholder(original)
  return { original, updated, nextNodes, connectionsUnchanged }
}

// 维护画布图、编辑历史及节点执行操作，并支持调用方自定义比较以避免无关渲染；生成状态由节点数据中的 status 表达。
export const useRFStore = createWithEqualityFn<RFState>((write, get) => {
  // 只复用成功同步过的节点与边数组组合。加载、撤销或外部直接换图后，首次编辑仍按原路径校准引用。
  const syncedEdges = new WeakMap<Node[], Edge[]>()
  type GraphPatch = Partial<RFState> & { connectionsUnchanged?: boolean }

  // 只有调用方确认端点和引用都未变时才能复用。控制标记仅在本次写入使用，不进入 Store 或历史。
  const set = (update: GraphPatch | ((state: RFState) => GraphPatch)) => write(state => {
    const result = typeof update === 'function' ? update(state) : update
    if (!result.nodes && !result.edges) return result
    const synced = syncedEdges.get(state.nodes) === state.edges
    if (synced && result === state) return state
    const { connectionsUnchanged, ...patch } = result
    const edges = patch.edges ?? state.edges
    if (synced && connectionsUnchanged) {
      syncedEdges.set(patch.nodes ?? state.nodes, edges)
      return patch
    }
    const nodes = patch.nodes ? maintainCanvasNodeConnections(state.nodes, patch.nodes) : state.nodes
    const updated = syncCanvasNodeConnections(nodes, edges)
    // 单独改边不会为新加载的占位节点补齐引用，须等首次节点维护后再复用。
    if (patch.nodes || synced) syncedEdges.set(updated, edges)
    return { ...patch, nodes: updated }
  })
  // 图事务只写入调用方给出的节点和连线，不由素材变化补写模型模式或参数。
  const setGraph = (update: (state: RFState) => GraphPatch) => set(update)
  return ({
  nodes: [],
  edges: [],
  nextGroupId: 1,
  lastGroupArrangeDirection: 'grid',
  deferredGraphEdit: 0,
  historyPast: [],
  historyFuture: [],
  clipboard: null,
  // 拖动中只应用位置和选中变化。松手或混合编辑时才为组归属、删除和手动缩放建立原节点索引。
  onNodesChange: (changes) => setGraph((s) => {
    let hasDragMove = false
    let isDragStart = false
    let dragOnly = true
    const dragStopNodeIds = new Set<string>()
    for (const change of changes) {
      if (change.type === 'select') continue
      if (change.type === 'position' && change.dragging === true) {
        hasDragMove = true
        if (change.id && !activeDragNodeIds.has(change.id)) {
          activeDragNodeIds.add(change.id)
          isDragStart = true
        }
        continue
      }
      dragOnly = false
      if (change.type === 'position' && change.dragging === false && change.id) {
        activeDragNodeIds.delete(change.id)
        dragStopNodeIds.add(change.id)
      }
    }
    if (hasDragMove && dragOnly) {
      return {
        nodes: applyNodeChanges(changes, s.nodes),
        connectionsUnchanged: true,
        ...(isDragStart ? { historyPast: appendUndoSnapshot(s), historyFuture: [] } : {}),
      }
    }

    let originalById: Map<string, Node> | undefined
    const movedGroupIds = new Set<string>()
    const resizedSizes = new Map<string, { width: number; height: number }>()
    const affectedGroupIds = new Set<string>()
    const layoutGroupIds = new Set<string>()
    let hasContentChange = false
    let needsEdgeSanitize = false
    for (const change of changes) {
      // 选中和常规测量只交给 React Flow，均不需要读取变化前的整图。
      if (change.type === 'select' || (change.type === 'dimensions' && change.resizing === undefined)) continue
      const id = 'id' in change ? change.id : ''
      if (id && !originalById) originalById = new Map(s.nodes.map(node => [node.id, node]))
      const original = originalById?.get(id)
      if (change.type === 'remove' && original) {
        const ui = useUIStore.getState()
        suppressCanvasJob(original.data, ui.currentProject?.id || '', ui.currentFlow.id || '')
      }
      if (id && (change.type === 'remove' || change.type === 'replace' || (change.type === 'position' && change.dragging === false))) {
        const parentId = original && getNodeParentId(original)
        if (parentId) affectedGroupIds.add(parentId)
      }

      if (change.type === 'position') {
        if (original?.type === 'groupNode') movedGroupIds.add(id)
        // 程序设置坐标仍按普通内容变更处理。
        if (change.dragging !== true && change.dragging !== false) hasContentChange = true
        continue
      }

      if (change.type === 'dimensions') {
        if (!id) continue
        // 仅接受手动缩放过程及对应的结束事件，保留未取整的真实尺寸。
        const resizing = change.resizing === true
        const resizeEnded = change.resizing === false && original?.resizing
        if (!resizing && !resizeEnded) continue
        if (resizing && !original?.resizing) hasContentChange = true
        const width = Number(change.dimensions?.width)
        const height = Number(change.dimensions?.height)
        if (Number.isFinite(width) && width > 0 && Number.isFinite(height) && height > 0) {
          resizedSizes.set(id, { width, height })
          const parentId = original && getNodeParentId(original)
          if (parentId) layoutGroupIds.add(parentId)
        }
        continue
      }

      // 新增、删除或替换节点后才需要重新检查连线端点。
      needsEdgeSanitize = true
      hasContentChange = true
    }

    // 收齐本批所有位置事件再排除整组移动，避免成员测量先到时误改组框。
    for (const id of movedGroupIds) layoutGroupIds.delete(id)
    const changedNodes = applyNodeChanges(changes, s.nodes)
    const rawUpdated = resizedSizes.size ? changedNodes.map(node => {
      const size = resizedSizes.get(node.id)
      return size ? { ...node, data: { ...node.data, persistedSize: size },
        ...(node.type === 'groupNode' ? { style: { ...node.style, width: size.width, height: size.height } } : {}) } : node
    }) : changedNodes

    const membershipMovedNodeIds = new Set<string>()
    for (const id of dragStopNodeIds) {
      const original = originalById?.get(id)
      if (!original || original.type === 'groupNode') continue
      const parentId = getNodeParentId(original)
      if (parentId && movedGroupIds.has(parentId)) continue
      membershipMovedNodeIds.add(id)
      if (parentId) layoutGroupIds.add(parentId)
    }

    let updated = rawUpdated
    if (membershipMovedNodeIds.size) {
      updated = applyGroupMembershipOnDragStop(rawUpdated, membershipMovedNodeIds)
      // 组内移动、离组和跨组均在拖动结束时重算可见外框。
      for (const node of updated) {
        if (!membershipMovedNodeIds.has(node.id)) continue
        const parentId = getNodeParentId(node)
        if (parentId && !movedGroupIds.has(parentId)) layoutGroupIds.add(parentId)
      }
    }

    const beforeDissolve = updated.length
    updated = ensureParentFirstOrder(dissolveSmallAffectedGroups(updated, affectedGroupIds))
    // 调整组框与清理临时字段都不改变父子关系，无需再次排序。
    if (layoutGroupIds.size) {
      updated = autoFitGroupNodes(updated, layoutGroupIds, 'fit', membershipMovedNodeIds.size > 0)
    }
    updated = updated.map(node => stripNodePositionInternals(layoutGroupIds.size ? enforceNodeSelectability(node) : node))
    const shouldCaptureHistory = hasContentChange || isDragStart
    const connectionsUnchanged = !needsEdgeSanitize && updated.length === beforeDissolve
    const edges = connectionsUnchanged ? s.edges : sanitizeEdgesForNodes(updated, s.edges)
    return {
      nodes: updated, connectionsUnchanged,
      ...(edges !== s.edges || shouldCaptureHistory ? { edges } : {}),
      ...(shouldCaptureHistory ? { historyPast: appendUndoSnapshot(s), historyFuture: [] } : {}),
    }
  }),
  // 纯选中不改线。新增和改接按当前配置校验，同批删除或改接的旧目标统一重新编号。
  onEdgesChange: (changes) => setGraph((s) => {
    const updated = applyEdgeChanges(changes, s.edges)
    if (changes.every(change => change.type === 'select')) return { edges: updated, connectionsUnchanged: true }
    let previousById: Map<string, Edge> | undefined
    const targets = new Set<string>()
    let nextEdges = updated
    for (const change of changes) {
      if (change.type === 'select') continue
      let old: Edge | undefined
      if (change.type !== 'add') {
        previousById ??= new Map(s.edges.map(edge => [edge.id, edge]))
        old = previousById.get(change.id)
        if (old && (change.type === 'remove' || old.target !== change.item.target)) targets.add(old.target)
        if (change.type === 'remove') continue
      }
      const edge = change.item
      if (old && old.source === edge.source && old.target === edge.target
        && old.sourceHandle === edge.sourceHandle && old.targetHandle === edge.targetHandle) continue
      if (!canAddCanvasEdge(s.nodes, updated.filter(other => other.id !== edge.id), edge)) return {}
      nextEdges = appendCanvasConnection(s.nodes, nextEdges.filter(other => other.id !== edge.id), edge)
    }
    if (targets.size) nextEdges = numberCanvasTargetEdges(s.nodes, nextEdges, targets)
    const past = appendUndoSnapshot(s)
    return { edges: nextEdges, historyPast: past, historyFuture: [] }
  }),
  // 拖线、快捷连线和程序式连接在提交时统一复核规则，并一次更新两端引用和撤销历史。
  onConnect: (connection: Connection) => setGraph((s) => {
    const style = connection as CanvasConnectionWithStyleFields
    const [edge] = addEdge({
      ...connection, animated: style.animated === true,
      type: typeof style.type === 'string' && style.type.trim() ? style.type : 'typed',
    }, [])
    if (!edge || !canAddCanvasEdge(s.nodes, s.edges, edge)) return {}
    return {
      edges: appendCanvasConnection(s.nodes, s.edges, edge),
      historyPast: appendUndoSnapshot(s),
      historyFuture: [],
    }
  }),
  // 对当前选区复核所有来源，一次写入有效边及可选的新节点，返回实际新增边数。空结果不改图和历史。
  connectSelection: (selectionIds, destination) => {
    const ui = useUIStore.getState()
    const { config, templates, response } = useCanvasModelCatalogStore.getState()
    if (ui.viewOnly || !config) return 0
    const { nodes, edges } = get()
    const selection = getBatchSelection(nodes, config)
    if (!selection || selection.ids.length !== selectionIds.length || selection.ids.some((id, i) => id !== selectionIds[i])) return 0
    const plan = planBatchConnections(nodes, edges, selection, destination, config)
    if (!plan.length) return 0

    const target = 'nodeId' in destination ? destination.nodeId : genNodeId()
    let nextNodes = nodes
    let nextEdges = edges
    if ('kind' in destination) {
      if (!templates || !response) throw new Error('节点配置尚未加载完成')
      const { kind, position } = destination
      const defaults = buildTaskNodeDefaults(kind, { config, templates, models: response.data.models })
      const node: Node = {
        id: target, type: 'taskNode', selected: true,
        position: positionAtCanvasHandle(kind, plan[0].targetHandle, position),
        data: { ...defaults, label: getTaskNodeSchema(kind).label, kind },
      }
      nextNodes = [...nodes.map(item => item.selected ? { ...item, selected: false } : item), node]
      nextEdges = edges.map(edge => edge.selected ? { ...edge, selected: false } : edge)
    }
    // 保留旧入线的相对顺序；所有新边追加完成后只编号一次，避免逐条更新 Store 和历史。
    const additions = plan.map(({ role, ...connection }) => {
      const [edge] = addEdge({ ...connection, target, type: ui.edgeRoute === 'orth' ? 'orth' : 'typed',
        animated: false, data: { role } }, [])
      if (!edge) throw new Error('无法建立选区连线')
      return edge
    })
    setGraph(s => ({
      ...(nextNodes !== nodes ? { nodes: nextNodes } : {}),
      edges: numberCanvasTargetEdges(nextNodes, [...nextEdges, ...additions], target),
      historyPast: appendUndoSnapshot({ nodes, edges, historyPast: s.historyPast }),
      historyFuture: [],
    }))
    if ('kind' in destination) requestCanvasNodeFocus([target])
    return additions.length
  },
  // 按模板创建节点，自动接入 connectFrom 上游；节点、连线、组框共用一次事务和撤销。
  addNode: (type, label, extra, reservedId) => setGraph((s) => {
    if (useUIStore.getState().viewOnly) return {}
    if (type === 'groupNode') return {}
    if (type !== 'taskNode') throw new Error('当前创建入口只接受节点模板支持的任务类型')
    const id = reservedId || genNodeId()
    if (s.nodes.some(node => node.id === id)) throw new Error('节点身份已存在，无法重复创建')
    const rawExtra: Record<string, unknown> = extra || {}
    if (type === 'taskNode') getTaskNodeSchema(typeof rawExtra.kind === 'string' ? rawExtra.kind : null)
    const { label: extraLabel, autoLabel, position: preferredPosition, centerInViewport, placement, connectFrom, interactionVersion, parentId: requestedParentIdRaw, ...restExtra } = rawExtra
    const requestedParentId =
      typeof requestedParentIdRaw === 'string' && requestedParentIdRaw.trim()
        ? requestedParentIdRaw.trim()
        : null
    const desiredParentId = requestedParentId
    const parentId =
      desiredParentId && s.nodes.some((n) => n.type === 'groupNode' && n.id === desiredParentId)
        ? desiredParentId
        : null
    let finalLabel = label ?? extraLabel ?? type
    const allowAutoLabel = type === 'taskNode' && autoLabel !== false
    if (allowAutoLabel) {
      const kind = normalizeTaskNodeKind(typeof restExtra.kind === 'string' ? restExtra.kind : null) || null
      const schema = getTaskNodeSchema(kind)
      const schemaLabel = schema.label || kind || '节点'
      const sameKindCount = s.nodes.filter((n) => {
        if (n.type !== 'taskNode') return false
        const nodeKind = readNodeDataRecord(n).kind
        return normalizeTaskNodeKind(typeof nodeKind === 'string' ? nodeKind : null) === kind
      }).length
      const autoGeneratedLabel = `${schemaLabel}-${sameKindCount + 1}`
      const normalizedLabel = typeof finalLabel === 'string' ? finalLabel.trim() : ''
      const normalizedLabelLower = normalizedLabel.toLowerCase()
      const kindLower = typeof kind === 'string' ? kind.toLowerCase() : null
      const shouldUseAutoLabel =
        !normalizedLabel ||
        normalizedLabel === type ||
        normalizedLabel === schemaLabel ||
        (kindLower ? normalizedLabelLower === kindLower : false)
      if (shouldUseAutoLabel) {
        finalLabel = autoGeneratedLabel
      }
    }
    const taskKind =
      type === 'taskNode'
        ? normalizeTaskNodeKind(typeof restExtra.kind === 'string' ? restExtra.kind : null) || null
        : null
    const taskCoreType = taskKind ? getTaskNodeCoreType(taskKind) : null
    const taskFallbackSize =
      type === 'taskNode'
        ? estimateNodeRenderSize({
            kind: taskKind ?? undefined,
            coreType: taskCoreType ?? undefined,
            data: restExtra,
          })
        : null
    const fallbackW = taskFallbackSize ? taskFallbackSize.w : 220
    const fallbackH = taskFallbackSize ? taskFallbackSize.h : 120
    const defaultPosition = computeContextAwarePosition(s.nodes, { w: fallbackW, h: fallbackH })
    const preferredPositionRecord = getRecordValue(preferredPosition)
    const preferredX = Number(preferredPositionRecord.x)
    const preferredY = Number(preferredPositionRecord.y)
    const hasPreferred = Number.isFinite(preferredX) && Number.isFinite(preferredY)
    let position: XY = hasPreferred ? { x: preferredX, y: preferredY } : defaultPosition
	    if (!hasPreferred && parentId) {
	      const siblings = s.nodes
	        .filter((n) => getNodeParentId(n) === parentId && n.type === 'taskNode')
	        .sort((a, b) => {
          const ay = Number(a.position?.y ?? 0)
          const by = Number(b.position?.y ?? 0)
          if (ay !== by) return ay - by
          const ax = Number(a.position?.x ?? 0)
          const bx = Number(b.position?.x ?? 0)
          return ax - bx
        })
      if (!siblings.length) {
        position = { x: 24, y: 24 }
      } else {
        const last = siblings[siblings.length - 1]
        const lastY = Number(last.position?.y ?? 24)
        position = { x: 24, y: Number.isFinite(lastY) ? lastY + 96 : 120 }
      }
    }

    const catalog = useCanvasModelCatalogStore.getState()
    // 手动创建必须有当前模板；服务端资源节点由专用导入入口提供完整原节点。
    if (type === 'taskNode' && taskKind && (!catalog.config || !catalog.templates || !catalog.response)) {
      throw new Error('画布配置尚未就绪')
    }
    const templateDefaults = type === 'taskNode' && taskKind && catalog.config && catalog.templates && catalog.response
      ? buildTaskNodeDefaults(taskKind, { config: catalog.config, templates: catalog.templates, models: catalog.response.data.models })
      : {}
    const initialData = { ...templateDefaults, ...restExtra }
    let dataExtra = initialData
    if (type === 'taskNode') {
      const taskNodeData = dataExtra as Record<string, unknown>
      const rawKindValue = typeof taskNodeData.kind === 'string' ? taskNodeData.kind.trim() : ''
      const kindValue =
        normalizeTaskNodeKind(rawKindValue) || null
      if (kindValue && kindValue !== dataExtra.kind) {
        dataExtra = {
          ...dataExtra,
          kind: kindValue,
        }
      }

    }

      const node: Node = {
      id,
	      type,
      position,
      ...(parentId ? { parentId } : {}),
      // 本地节点只保留业务输入；按钮与连线手柄由画布配置和节点规则提供。
      data: {
        ...dataExtra,
        label: finalLabel,
      },
    }
    const selectNew = interactionVersion === undefined || interactionVersion === captureCanvasInteraction()
    const source = connectFrom as Omit<Connection, 'target'> | undefined
    // 清除旧选中态后再选中新节点，避免 React Flow 把旧节点继续提升到新节点上方。
    const nextNodesRaw = [
      ...s.nodes.map(existing => selectNew && existing.selected ? { ...existing, selected: false } : existing),
      ...placeConnectedCanvasNodes(s.nodes, [{ ...enforceNodeSelectability(node), selected: selectNew }],
        source ? [{ source: source.source, target: id }] : [],
        placement as import('@/page/canvaspage/canvasPlacement').CanvasPlacement ?? { mode: hasPreferred ? 'exact' : 'auto' }),
    ]
    const nextNodes = ensureParentFirstOrder(parentId ? autoFitGroupNodes(nextNodesRaw, new Set([parentId]), 'contain') : nextNodesRaw)
    let nextEdges = s.edges.map(edge => selectNew && edge.selected ? { ...edge, selected: false } : edge)
    if (source) {
      const [edge] = addEdge({ ...source, target: id, type: 'typed' }, [])
      if (!edge || !canAddCanvasEdge(nextNodes, nextEdges, edge, 'newTarget')) throw new Error('来源与新节点无法建立连线')
      nextEdges = appendCanvasConnection(nextNodes, nextEdges, edge)
    }
    const past = appendUndoSnapshot(s)
    requestCanvasNodeFocus([id], { interactionVersion: typeof interactionVersion === 'number' ? interactionVersion : undefined })
    return { nodes: nextNodes, edges: nextEdges, historyPast: past, historyFuture: [] }
  }),
  /** 按当前画布回写服务端版本；只同步元信息，不恢复节点、不覆盖编辑或新增撤销记录。 */
  applyNodeVersions: (flowId, versions) => set((s) => {
    if (useUIStore.getState().currentFlow.id !== flowId || !versions.size) return {}
    /** 保留未变节点身份，历史快照也仅推进版本，撤销不能恢复过期版本。 */
    const patchVersions = (nodes: Node[]): Node[] => {
      let changed = false
      const next = nodes.map(node => {
        const version = versions.get(node.id)
        if (version === undefined || (typeof node.data.version === 'number' && node.data.version > version)) return node
        const raw = node.data.graphNode as GraphNode | undefined
        if (node.data.version === version && (!raw || raw.version === version)) return node
        changed = true
        return { ...node, data: { ...node.data, version, ...(raw ? { graphNode: { ...raw, version } } : {}) } }
      })
      return changed ? next : nodes
    }
    return { nodes: patchVersions(s.nodes), connectionsUnchanged: true,
      historyPast: s.historyPast.map(snapshot => ({ ...snapshot, nodes: patchVersions(snapshot.nodes) })),
      historyFuture: s.historyFuture.map(snapshot => ({ ...snapshot, nodes: patchVersions(snapshot.nodes) })),
    }
  }),
  // 清空当前图与分组序号，任务节点身份始终由 UUID 生成。
  reset: () => set({ nodes: [], edges: [], nextGroupId: 1, lastGroupArrangeDirection: 'grid' }),
  // 加载当前图投影，保留原节点元数据；仅扩张包不住成员的旧组框。
  load: (data, options) => {
    if (!data) return
    for (const node of data.nodes) {
      if (node.type === 'taskNode') getTaskNodeSchema(typeof node.data?.kind === 'string' ? node.data.kind : null)
    }
    const upgradedNodes = data.nodes.map(enforceNodeSelectability)
    const sanitizedEdges = sanitizeEdgesForNodes(upgradedNodes, data.edges)
    const layoutMode = options?.layout ?? 'preserve'
    const historyMode = options?.history ?? 'push'
    const baseNodes = ensureParentFirstOrder(upgradedNodes)
    const layoutResolvedNodes = (() => {
      // 旧组框可能按素材占位尺寸保存；只扩张不足的边，不重排成员或收紧手动留白。
      if (layoutMode === 'preserve') return autoFitGroupNodes(baseNodes, undefined, 'contain')

      // 显式布局模式才重排节点；普通加载仅补足旧组框，不改变成员的画布绝对位置。
      const intraGroupFixed = resolveIntraGroupOverlaps(baseNodes)
      const fittedNodes = autoFitGroupNodes(intraGroupFixed)
      return layoutMode === 'dagReflow'
        ? applyDagTreeLayout(fittedNodes, sanitizedEdges).nodes
        : relayoutSiblingsAlongFlow(fittedNodes, sanitizedEdges, { kind: 'topLevel' })
    })()
	    write((s) => ({
      // 按 id 协调：未变节点/边复用旧引用，使 React Flow 的 memo 成立、不重渲染（去闪烁）。
      nodes: reconcileById(s.nodes, layoutResolvedNodes),
      edges: reconcileById(s.edges, sanitizedEdges),
      nextGroupId: computeNextGroupId(layoutResolvedNodes),
      historyPast: historyMode === 'preserve'
        ? s.historyPast
        : appendUndoSnapshot(s),
      historyFuture: historyMode === 'preserve' ? s.historyFuture : [],
    }))
  },
  // 按复制和断线的选区范围删除并解散空组和单节点组。只读或空选区不写撤销记录。
  removeSelected: () => setGraph((s) => {
    if (useUIStore.getState().viewOnly) return {}
    const idsToDelete = getSelectedNodeIds(s.nodes)
    if (!idsToDelete.size) return {}

	    // 先取得被删节点的原父组；自动解组后按实际剩余节点清理连线。
	    const affectedGroupIds = new Set(s.nodes
	      .filter(n => idsToDelete.has(n.id))
	      .map(getNodeParentId)
	      .filter((id): id is string => id !== null))
	    const remainingNodes = s.nodes.filter(n => !idsToDelete.has(n.id))
	    const chatScope = useUIStore.getState()
    for (const node of s.nodes) if (idsToDelete.has(node.id)) {
      suppressCanvasJob(node.data, chatScope.currentProject?.id || '', chatScope.currentFlow.id || '')
    }
    const nextNodes = dissolveSmallAffectedGroups(remainingNodes, affectedGroupIds)
	    const remainingNodeIds = new Set(nextNodes.map(n => n.id))
	    const remainingEdges = s.edges.filter(e => remainingNodeIds.has(e.source) && remainingNodeIds.has(e.target))

    return {
      nodes: nextNodes,
      edges: remainingEdges,
      historyPast: appendUndoSnapshot(s),
      historyFuture: [],
    }
  }),
  // 只断开指定方向跨越选区的直接连线，返回是否发生修改，供快捷键决定是否消费按键。
  disconnectSelection: (direction) => {
    if (useUIStore.getState().viewOnly) return false
    const state = get()
    const selected = getSelectedNodeIds(state.nodes)
    if (!selected.size) return false
    const removed = new Map<string, Edge>()
    for (const edge of state.edges) {
      const sourceInside = selected.has(edge.source)
      const targetInside = selected.has(edge.target)
      if (sourceInside === targetInside) continue
      if (direction === 'incoming' ? targetInside : sourceInside) removed.set(edge.id, edge)
    }
    if (!removed.size) return false

    // 历史保存整图，需同步移除同一条边，避免撤销其他编辑时恢复断线。原快照的选区不参与筛选。
    const disconnectSnapshot = (snapshot: Pick<RFState, 'nodes' | 'edges'>) => {
      const edges = removeCanvasConnections(snapshot.nodes, snapshot.edges, removed)
      return edges === snapshot.edges ? snapshot : { edges, nodes: syncCanvasNodeConnections(snapshot.nodes, edges) }
    }
    set({
      edges: removeCanvasConnections(state.nodes, state.edges, removed),
      historyPast: state.historyPast.map(disconnectSnapshot),
      historyFuture: state.historyFuture.map(disconnectSnapshot),
    })
    return true
  },
  // 更新节点名称并记录历史；只读时保留原名称。
  updateNodeLabel: (id, label) => set((s) => (useUIStore.getState().viewOnly ? {} : {
    connectionsUnchanged: true,
    nodes: s.nodes.map((n) => (n.id === id ? { ...n, data: { ...n.data, label } } : n)),
    historyPast: appendUndoSnapshot(s),
    historyFuture: [],
  })),
  // 合并节点补丁；操作区草稿延迟保存，素材触发的自动补选保留已有撤销与重做记录。
  updateNodeData: (id, patch, options) => setGraph((s) => {
    if (useUIStore.getState().viewOnly) return {}
    const change = applyNodeDataPatch(s.nodes, id, patch, 'edit')
    if (!change) return s
    const { original, updated, nextNodes } = change
    const parentId = getNodeParentId(updated)
    const previousSize = parentId && getNodeSizeForGroupLayout(original)
    const updatedSize = parentId && getNodeSizeForGroupLayout(updated)
    // 当前结果切换改变媒体高度时，仅补足所属组的线框，不收紧手动调整的组框。
    const sizeChanged = previousSize && updatedSize && (previousSize.w !== updatedSize.w || previousSize.h !== updatedSize.h)
    return {
      nodes: parentId && sizeChanged ? autoFitGroupNodes(nextNodes, new Set([parentId]), 'contain') : nextNodes,
      connectionsUnchanged: change.connectionsUnchanged,
      ...(options?.deferAutoSave ? { deferredGraphEdit: s.deferredGraphEdit + 1 } : null),
      historyPast: options?.preserveHistory ? s.historyPast : appendUndoSnapshot(s),
      historyFuture: options?.preserveHistory ? s.historyFuture : [],
    }
  }),
  // 校验导入节点及自动入线，自动下游按来源双列追加；历史恢复保留原坐标且不移动视口。
  appendImportedNodes: (nodes, connections = [], context = {}) => setGraph((s) => {
    if (!nodes.length && !connections.length) return {}
    if (new Set([...s.nodes, ...nodes].map(node => node.id)).size !== s.nodes.length + nodes.length) throw new Error('画布节点 ID 重复')
    const imported = nodes.filter(node => !isCanvasUploadPlaceholder(node)).map(node => {
      const raw = node.data.graphNode as GraphNode | undefined
      if (!raw || raw.id !== node.id) throw new Error(`导入节点缺少完整原始数据或身份不一致：${node.id}`)
      graphNodeToRuntimeData(raw)
      return raw
    })
    // 会话提交可能只取暂存批次的一部分，先确认本次入图的两端齐全，避免遗失出线。
    const errors = validateCanvasNodes(imported)
    if (errors.length) throw new Error(`导入节点无效：${errors[0]}`)
    const edges = toReactFlowEdges({ nodes: imported })
    if (edges.some(edge => s.edges.some(existing => existing.id === edge.id))) throw new Error('画布连线 ID 重复')
    const placed = context.origin === 'restore' ? nodes : placeConnectedCanvasNodes(s.nodes, nodes, [...edges, ...connections], context.placement)
    const selectNew = context.origin !== 'restore' && !context.batch
      && (context.interactionVersion === undefined || context.interactionVersion === captureCanvasInteraction())
    const allNodes = selectNew
      ? [...s.nodes.map(node => node.selected ? { ...node, selected: false } : node), ...placed.map(node => ({ ...node, selected: true }))]
      : [...s.nodes, ...placed.map(node => context.interactionVersion !== undefined ? { ...node, selected: false } : node)]
    let nextEdges = [...s.edges, ...edges]
    for (const connection of connections) {
      const [edge] = addEdge({ ...connection, type: 'typed' }, [])
      // 导入也可能是给已有目标添加上游，只有本批新增的目标才能使用抽帧例外。
      const mode = nodes.some(node => node.id === connection.target) ? 'newTarget' : 'standard'
      if (!edge || !canAddCanvasEdge(allNodes, nextEdges, edge, mode) || nextEdges.some(item => item.id === edge.id)) {
        throw new Error('来源与新增节点无法建立连线')
      }
      nextEdges = appendCanvasConnection(allNodes, nextEdges, edge)
    }
    requestCanvasNodeFocus(nodes.map(node => node.id), context)
    return {
      edges: nextEdges,
      nodes: autoFitGroupNodes(allNodes, new Set(placed.flatMap(node => node.parentId ? [node.parentId] : [])), 'contain'),
      historyPast: appendUndoSnapshot(s),
      historyFuture: [],
    }
  }),
  // 上传占位出现时建立仅用于展示的入线；配置与句柄仍按当前画布检查，不记录撤销或保存字段。
  connectUploadPlaceholderToNode: (sourceId, targetId) => set((s) => {
    if (useUIStore.getState().viewOnly) return {}
    const source = s.nodes.find(node => node.id === sourceId)
    const target = s.nodes.find(node => node.id === targetId)
    if (!source || !isCanvasUploadPlaceholder(source) || !target || typeof source.data.kind !== 'string'
      || typeof target.data.kind !== 'string') return {}
    const sourceHandle = getStaticTaskHandles(getTaskNodeSchema(source.data.kind).handles).sources[0]?.id
    const targets = getStaticTaskHandles(getTaskNodeSchema(target.data.kind).handles).targets
    const targetHandle = (targets.find(handle => handle.type === source.data.kind)
      ?? targets.find(handle => handle.type === 'any') ?? targets[0])?.id
    if (!sourceHandle || !targetHandle) return {}
    const [edge] = addEdge({ source: sourceId, target: targetId, sourceHandle, targetHandle,
      data: { role: '', order: null }, type: useUIStore.getState().edgeRoute === 'orth' ? 'orth' : 'typed' }, [])
    if (!edge || !canAddCanvasEdge(s.nodes, s.edges, edge, 'uploadPreview')) return {}
    return { edges: [...s.edges, edge] }
  }),
  // 完整结果替换当前与历史中的上传占位；已撤销／删除时只更新快照，不重建当前图。
  replaceUploadPlaceholderWithServerNode: (placeholderId, serverNode) => setGraph((s) => {
    // 同一转换用于当前图及撤销快照，保证父组尺寸、连线身份和两端引用一致。
    const replace = (snapshot: { nodes: Node[]; edges: Edge[] }) => {
      const placeholder = snapshot.nodes.find(node => node.id === placeholderId && isCanvasUploadPlaceholder(node))
      if (!placeholder) return snapshot
      if (snapshot.nodes.some(node => node.id === serverNode.id && node.id !== placeholderId)) throw new Error('画布节点 ID 重复')
      let nodes = snapshot.nodes.map(node => node === placeholder
        ? { ...serverNode, position: node.position, parentId: node.parentId, selected: node.selected } : node)
      let edges = snapshot.edges.filter(edge => edge.source !== placeholderId && edge.target !== placeholderId)
      for (const pending of snapshot.edges.filter(edge => edge.source === placeholderId)) {
        const [edge] = addEdge({ source: serverNode.id, target: pending.target,
          sourceHandle: pending.sourceHandle ?? null, targetHandle: pending.targetHandle ?? null, type: pending.type ?? 'typed' }, [])
        if (!useUIStore.getState().viewOnly && edge && canAddCanvasEdge(nodes, edges, edge)
          && !edges.some(item => item.id === edge.id)) edges = appendCanvasConnection(nodes, edges, edge)
      }
      if (placeholder.parentId) nodes = autoFitGroupNodes(nodes, new Set([placeholder.parentId]), 'contain')
      return { nodes: syncCanvasNodeConnections(nodes, edges), edges }
    }
    const current = replace(s)
    if (current !== s) requestCanvasNodeFocus([serverNode.id], { replacedId: placeholderId })
    return {
      ...(current === s ? {} : current),
      historyPast: s.historyPast.map(replace), historyFuture: s.historyFuture.map(replace),
    }
  }),
  // 完整响应替换业务数据，保留用户最新位置与父组；媒体尺寸变化只补足所属组框。
  replaceNodeFromServer: (node) => set((s) => {
    const current = s.nodes.find(item => item.id === node.id)
    if (!current) throw new Error('结果目标节点已不存在')
    if (!Number.isInteger(node.version) || Number(node.version) < 0) throw new Error('完整任务 node 缺少版本')
    if (!Number.isFinite(node.position?.x) || !Number.isFinite(node.position?.y)) throw new Error('完整任务 node 缺少坐标')
    const projected = toReactFlowNodes({ nodes: [node] })[0]
    projected.position = current.position
    projected.parentId = current.parentId
    const rawNodes = s.nodes.filter(item => !isCanvasUploadPlaceholder(item)).map(item => {
      if (item.id === node.id) return node.node_type === 'group' ? node : { ...node, group_id: current.parentId ?? null }
      const raw = item.data.graphNode as GraphNode | undefined
      if (!raw) throw new Error(`节点缺少完整原始数据：${item.id}`)
      // 组根的成员归属字段已退役，结果回写时只同步普通节点的父组。
      return { ...raw, id: item.id, ...(raw.node_type === 'group' ? {} : { group_id: item.parentId ?? null }),
        connections: item.data.connections as GraphNode['connections'] }
    })
    // 涉及对端关系变化时必须由服务端给出整图，不能在前端补造另一端引用。
    const errors = validateCanvasNodes(rawNodes)
    if (errors.length) throw new Error(`完整节点无法回写：${errors[0]}`)
    const runtime = Object.fromEntries(['runToken', 'logs', 'museTaskId', 'museSessionId']
      .filter(key => Object.prototype.hasOwnProperty.call(current.data, key)).map(key => [key, current.data[key]]))
    const nextNodes = s.nodes.map(item => item.id === node.id ? { ...projected, selected: item.selected, data: { ...runtime, ...projected.data } } : item)
    return {
      nodes: projected.parentId ? autoFitGroupNodes(nextNodes, new Set([projected.parentId]), 'contain') : nextNodes,
      edges: toReactFlowEdges({ nodes: rawNodes }),
      historyPast: appendUndoSnapshot(s), historyFuture: [],
    }
  }),
  // 运行回写同步文本输入，不改手动编辑历史、延迟保存计数或组框。
  patchNodeDataWithoutHistory: (id, patch) => setGraph((s) => {
    const change = applyNodeDataPatch(s.nodes, id, patch, 'runtime')
    return change ? { nodes: change.nextNodes, connectionsUnchanged: change.connectionsUnchanged } : {}
  }),
  // 回写任务结果并同步下游自动参数，再按既有时序持久化终态。
  setNodeStatus: (id, status, patch) => {
    const sanitizedPatch: Record<string, unknown> =
      patch && typeof patch === 'object'
        ? { ...(patch as Record<string, unknown>) }
        : {}

    if ('lastError' in sanitizedPatch) {
      const message = formatErrorMessage(sanitizedPatch.lastError).trim()
      const rawLastError = sanitizedPatch.lastError
      if (message && rawLastError && typeof rawLastError === 'object' && !Array.isArray(rawLastError)) {
        sanitizedPatch.lastError = {
          ...(rawLastError as Record<string, unknown>),
          message,
        }
      } else {
        sanitizedPatch.lastError = message || undefined
      }
    }

    // Prevent stale error metadata from leaking into unrelated errors/success states.
    const hasOwn = (key: string) => Object.prototype.hasOwnProperty.call(sanitizedPatch, key)
    if (status === 'error') {
      if (!hasOwn('httpStatus')) sanitizedPatch.httpStatus = null
      if (!hasOwn('isQuotaExceeded')) sanitizedPatch.isQuotaExceeded = false
    } else {
      if (!hasOwn('lastError')) sanitizedPatch.lastError = undefined
      if (!hasOwn('httpStatus')) sanitizedPatch.httpStatus = null
      if (!hasOwn('isQuotaExceeded')) sanitizedPatch.isQuotaExceeded = false
    }
    setGraph((s) => ({
      nodes: s.nodes.map((n) => {
        if (n.id !== id) return n
        const currentData =
          n.data && typeof n.data === 'object'
            ? (n.data as Record<string, unknown>)
            : {}
        const nextDataBase: Record<string, unknown> = {
          ...currentData,
          status,
          ...reconcileTextNodePatch(currentData, sanitizedPatch),
        }
        return {
          ...n,
          data: nextDataBase,
        }
      })
    }))

  },
  // 增量追加执行日志，不修改节点引用关系。
  appendLog: (id, line) => set((s) => ({
    connectionsUnchanged: true,
    nodes: s.nodes.map((n) => {
      if (n.id !== id) return n
      const data = readNodeDataRecord(n)
      const logs = Array.isArray(data.logs) ? data.logs : []
      return { ...n, data: { ...data, logs: [...logs, line] } }
    })
  })),
  // 为旧执行器登记本轮身份并清理旧结果，供过期响应隔离使用。
  beginRunToken: (id) => {
    const runToken = genRunToken()
    set((s) => ({
      nodes: s.nodes.map((n) => {
        if (n.id !== id) return n
        const currentData = readNodeDataRecord(n)
        return {
          ...n,
          data: {
            ...currentData,
            runToken,
            lastError: undefined,
            lastResult: undefined,
            httpStatus: null,
            isQuotaExceeded: false,
            imageTaskId: '',
            imageTaskKind: '',
            videoTaskId: '',
          },
        }
      }),
    }))
    return runToken
  },
  // 保留执行器收尾入口。令牌由下一轮替换，迟到的收尾不能清除新令牌或触发整图更新。
  endRunToken: () => undefined,
  // 旧执行器仍用运行令牌隔离过期响应；节点不再提供本地停止动作。
  isCanceled: (id, runToken) => {
    const n = get().nodes.find((x) => x.id === id)
    if (!n) return true
    const data = readNodeDataRecord(n)
    if (runToken == null) return false
    const currentToken = data.runToken
    if (typeof currentToken !== 'string' || !currentToken.trim()) return true
    return currentToken !== runToken
  },
  // 运行选中节点及必要上游，统一等待 Job 查询终态后推进依赖。
  // 执行runSelected；只读时拒绝新的编辑或执行命令。
  runSelected: async () => {
    if (useUIStore.getState().viewOnly) return
    const s = get()
    const selected = s.nodes.find((n) => n.selected)
    if (!selected) return
    const selectedKind = readNodeDataRecord(selected).kind
    const kind = normalizeTaskNodeKind(typeof selectedKind === 'string' ? selectedKind : undefined)
    if (!kind) return
    await runNodeDagToTarget(selected.id, get, set, { concurrency: 1 })
  },
  // 空结果副本自动继承原入线（含抽帧来源）并据此落位，不继承出线，返回新 ID 供用户手动生成。
  regenerateNode: (id) => {
    let createdId = ''
    setGraph((s) => {
    if (useUIStore.getState().viewOnly) throw new Error('只读模式不可操作')
    const source = s.nodes.find(node => node.id === id)
    if (!source) throw new Error('节点已不存在')
    const kind = source.data.kind
    if (source.data.source !== 'generate' || (kind !== 'text' && kind !== 'image' && kind !== 'video' && kind !== 'audio')) {
      throw new Error('当前节点不支持重新生成')
    }
    if (source.data.status === 'queued' || source.data.status === 'running') throw new Error('请等待当前生成任务结束')
    const raw = source.data.graphNode as GraphNode | undefined
    if (!raw || raw.node_type !== 'task') throw new Error('节点缺少完整原始数据')
    graphNodeToRuntimeData(raw)
    const template = useCanvasModelCatalogStore.getState().templates?.templates[kind]?.nodes[0]
    if (!template || template.status?.state !== 'idle' || template.status.job_id !== null || template.status.error !== null || template.version !== 0
      || template.content?.selected_result_id !== '' || !Array.isArray(template.content.results)) {
      throw new Error('空白节点模板尚未就绪或结构不匹配')
    }
    if (!source.data.inputs || !source.data.content || !source.data.persistedSize) throw new Error('节点缺少当前输入或内容')
    if (!Number.isFinite(source.position.x) || !Number.isFinite(source.position.y)) throw new Error('节点坐标无效')
    const newId = genNodeId()
    const position = { x: source.position.x + getNodeSize(source).w + 80, y: source.position.y }
    // 引用仍指向原素材节点；名称、重复槽位与正文范围必须随提示词保留，连线无法重建这些绑定。
    const inputs = structuredClone(source.data.inputs) as GraphNode['inputs']
    const node: GraphNode = { ...structuredClone(raw), id: newId, version: template.version,
      name: source.data.label as string, group_id: source.parentId ?? null, position,
      size: structuredClone(source.data.persistedSize) as GraphNode['size'],
      status: { ...structuredClone(raw.status), ...structuredClone(template.status), state: 'idle' }, inputs,
      connections: { ...structuredClone(source.data.connections) as GraphNode['connections'], outgoing: [] },
      content: { ...structuredClone(source.data.content) as GraphNode['content'], selected_result_id: '', results: [] } }
    // 空白副本不继承原素材审核状态；两种标记一并清理，media_inputs 与其余扩展保留。
    const data = structuredClone(source.data)
    const materialKeys = ['is_asset_registered', 'isAssetRegistered', 'referenceImages', 'assetInputs', 'anchorBindings',
      'poseReferenceImages', 'poseStickmanUrl', 'poseMaskUrl']
    for (const key of materialKeys) { delete data[key]; delete node[key]; delete inputs[key] }
    // 旧执行进度和已退役任务身份不能随空白任务继续保存。
    for (const key of ['progress', 'runId']) delete (node.status as Record<string, unknown>)[key]
    for (const key of ['jobId', 'taskId', 'videoTaskId', 'generationError', 'runToken', 'logs', 'museTaskId', 'museSessionId']) delete data[key]
    const projected = toReactFlowNodes({ nodes: [node] })[0]
    const copy = enforceNodeSelectability({ ...stripNodeInternalSizeFields(stripNodePositionInternals(source)),
      ...projected, selected: true, data: { ...data, ...projected.data } })
    let edges = s.edges.map(edge => edge.selected ? { ...edge, selected: false } : edge)
    // 原节点与原边保留，副本只接收相同上游，不能成为原下游的额外输入。
    const copiedEdges = s.edges.filter(edge => edge.target === id).map(edge => ({
      ...structuredClone(edge), id: createUuid(), selected: false,
      target: newId,
    }))
    if (node.connections.incoming.some(ref => !copiedEdges.some(edge => edge.source === ref.id && edge.target === newId))) {
      throw new Error('原节点连线尚未完整加载，无法复制')
    }
    const placed = placeConnectedCanvasNodes(s.nodes, [copy], copiedEdges, { sourceIds: [id] })
    let nodes = [...s.nodes.map(item => item.selected ? { ...item, selected: false } : item), ...placed]
    for (const edge of copiedEdges) {
      if (!canAddCanvasEdge(nodes, edges, edge, 'newTarget')) throw new Error('原节点连线当前不可复制，请检查连接规则或上传状态')
      edges.push(edge)
    }
    // 仅为副本入线编号；保留原边的顺序与角色，不重排原下游引用。
    edges = numberCanvasTargetEdges(nodes, edges, newId)
    const connections = collectCanvasConnections(nodes, edges)
    nodes = nodes.map(item => {
      const value = connections.get(item.id)
      if (!value) return item
      const baseline = item.data.graphNode as GraphNode | undefined
      return { ...item, data: { ...item.data, connections: value,
        ...(baseline ? { graphNode: { ...baseline, connections: value } } : {}) } }
    })
    if (copy.parentId) nodes = autoFitGroupNodes(nodes, new Set([copy.parentId]), 'contain')
    requestCanvasNodeFocus([newId])
    createdId = newId
    return { nodes, edges,
      historyPast: appendUndoSnapshot(s), historyFuture: [] }
    })
    return createdId
  },
  // 在原视频右侧双列追加带引用的空白下游并选中；按原模型优先、目录顺序回退，不提交生成任务。
  createVideoDownstream: (id, capability) => setGraph((s) => {
    if (useUIStore.getState().viewOnly) throw new Error('只读模式不可操作')
    const source = s.nodes.find(node => node.id === id)
    if (!source || source.type !== 'taskNode' || source.data.kind !== 'video') throw new Error('当前节点不是视频节点')
    if (source.data.status === 'queued' || source.data.status === 'running') throw new Error('请等待当前生成任务结束')
    if (!hasCanvasNodeResult(source.data)) throw new Error('原视频尚未就绪')
    const { config, templates, response } = useCanvasModelCatalogStore.getState()
    if (!config || !templates || !response) throw new Error('模型目录尚未就绪')
    const models = response.data.models.filter(model => model.node_type === 'video'
      && !getModelSelectionReason(model, capability, { image: 0, video: 1, audio: 0, total: 1 }, 'node'))
    const model = models.find(item => item.id === readCanvasNodeModel(source.data)) ?? models[0]
    if (!model) throw new Error(`暂无支持${capability === 'video_edit' ? '视频编辑' : '视频延长'}的模型`)
    const bundle = { config, templates, models: response.data.models }
    const defaults = buildTaskNodeDefaults('video', bundle)
    const patch = buildCanvasModelSelectionPatch('video', {
      modelId: model.id, capabilityKey: capability,
      parameterValues: getCanvasParameterDefaults(getCanvasModelSettings(model, capability)),
    }, bundle, defaults.inputs)
    const newId = genNodeId()
    // 与原节点使用同一父组坐标系，首次落位由来源序列和右侧可用空间决定。
    const position = { x: source.position.x + getNodeSize(source).w + 80, y: source.position.y }
    const raw: GraphNode = { ...defaults.graphNode as GraphNode, id: newId,
      name: `视频-${s.nodes.filter(node => node.type === 'taskNode' && node.data.kind === 'video').length + 1}`,
      group_id: source.parentId ?? null, position, inputs: patch.inputs as GraphNode['inputs'] }
    const node = enforceNodeSelectability({ ...toReactFlowNodes({ nodes: [raw] })[0], selected: true })
    let nodes = [...s.nodes.map(item => item.selected ? { ...item, selected: false } : item), ...placeNewCanvasNodes(s.nodes, [node], { sourceIds: [id] })]
    const handles = getStaticTaskHandles(getTaskNodeSchema('video').handles)
    const sourceHandle = handles.sources.find(handle => handle.type === 'video')?.id
    const targetHandle = handles.targets.find(handle => handle.type === 'video' || handle.type === 'any')?.id
    if (!sourceHandle || !targetHandle) throw new Error('视频节点缺少连线入口')
    const [edge] = addEdge({ source: id, target: newId, sourceHandle, targetHandle,
      type: useUIStore.getState().edgeRoute === 'orth' ? 'orth' : 'typed' }, [])
    if (!edge || !canAddCanvasEdge(nodes, s.edges, edge)) throw new Error('当前配置不允许视频节点连线')
    const edges = appendCanvasConnection(nodes, s.edges.map(item => item.selected ? { ...item, selected: false } : item), edge)
    if (node.parentId) nodes = autoFitGroupNodes(nodes, new Set([node.parentId]), 'contain')
    // 节点、目标模式及入线同批提交，操作区首次挂载就能保留有效选择，不会被全能参考补选覆盖。
    requestCanvasNodeFocus([newId])
    return { nodes, edges,
      historyPast: appendUndoSnapshot(s), historyFuture: [] }
  }),
  // 复制完整组选区及内部连线，仅冻结到内部剪贴板；不写系统剪贴板，避免输入框粘贴节点 JSON。
  copySelected: () => set((s) => {
    const graph = getSelectedClipboard(s)
    if (!graph) return { clipboard: null }
    return { clipboard: graph }
  }),
  // 撤销图快照时同步任务节点存在性，恢复删除的节点或抑制被撤销的新增节点。
  // 执行undo用户操作；只读时不修改图和历史。
  undo: () => write((s) => {
    if (useUIStore.getState().viewOnly) return {}
    if (!s.historyPast.length) return {}
    const previous = s.historyPast[s.historyPast.length - 1]
    const rest = s.historyPast.slice(0, -1)
    const future = [cloneGraph(s.nodes, s.edges), ...s.historyFuture].slice(0, GRAPH_HISTORY_LIMIT)
    const ui = useUIStore.getState()
    reconcileCanvasJobHistory(s.nodes, previous.nodes, ui.currentProject?.id || '', ui.currentFlow.id || '')
    return { nodes: previous.nodes, edges: previous.edges, historyPast: rest, historyFuture: future }
  }),
  // 重做与撤销使用相同删除意图规则，防止迟到结果恢复已经再次移除的节点。
  // 执行redo用户操作；只读时不修改图和历史。
  redo: () => write((s) => {
    if (useUIStore.getState().viewOnly) return {}
    if (!s.historyFuture.length) return {}
    const next = s.historyFuture[0]
    const future = s.historyFuture.slice(1)
    const past = appendUndoSnapshot(s)
    const ui = useUIStore.getState()
    reconcileCanvasJobHistory(s.nodes, next.nodes, ui.currentProject?.id || '', ui.currentFlow.id || '')
    return { nodes: next.nodes, edges: next.edges, historyPast: past, historyFuture: future }
  }),
  /** 删除指定节点，并在同一次撤销记录中处理其父组的自动解组。 */
  // 执行deleteNode用户操作；只读时不修改图和历史。
  deleteNode: (id) => setGraph((s) => {
    if (useUIStore.getState().viewOnly) return {}
    const node = s.nodes.find(n => n.id === id)
    const parentId = node && getNodeParentId(node)
    if (node) {
      const ui = useUIStore.getState()
      suppressCanvasJob(node.data, ui.currentProject?.id || '', ui.currentFlow.id || '')
    }
    const nextNodesRaw = s.nodes.filter(n => n.id !== id)
    const nextNodes = dissolveSmallAffectedGroups(nextNodesRaw, new Set(parentId ? [parentId] : []))
    const remainingNodeIds = new Set(nextNodes.map(n => n.id))
    return {
      nodes: nextNodes,
      edges: s.edges.filter(e => remainingNodeIds.has(e.source) && remainingNodeIds.has(e.target)),
      historyPast: appendUndoSnapshot(s),
      historyFuture: [],
    }
  }),
  // 删除连线只更新图引用，不改写下游模型模式或参数。
  // 执行deleteEdge用户操作；只读时不修改图和历史。
  deleteEdge: (id) => setGraph((s) => {
    if (useUIStore.getState().viewOnly) return {}
    const target = s.edges.find(edge => edge.id === id)?.target
    const edges = s.edges.filter(edge => edge.id !== id)
    return {
      edges: target ? numberCanvasTargetEdges(s.nodes, edges, target) : edges,
      historyPast: appendUndoSnapshot(s),
      historyFuture: [],
    }
  }),
  // 显式调整素材顺序，同时将该顺序写入连线和两端引用，并记录一次历史。
  // 执行reorderEdgeForTarget用户操作；只读时不修改图和历史。
  reorderEdgeForTarget: (edgeId, direction) => set((s) => {
    if (useUIStore.getState().viewOnly) return {}
    const targetEdge = s.edges.find((edge) => edge.id === edgeId)
    if (!targetEdge) return {}

    const inboundIndices = s.edges
      .map((edge, index) => ({ edge, index }))
      .filter(({ edge }) => edge.target === targetEdge.target)
    if (inboundIndices.length < 2) return {}

    const displayOrdered = inboundIndices.map(({ edge }) => edge).reverse()
    const currentIndex = displayOrdered.findIndex((edge) => edge.id === edgeId)
    if (currentIndex < 0) return {}

    const delta = direction === 'left' ? -1 : 1
    const nextIndex = currentIndex + delta
    if (nextIndex < 0 || nextIndex >= displayOrdered.length) return {}

    const reorderedDisplay = displayOrdered.slice()
    const [moved] = reorderedDisplay.splice(currentIndex, 1)
    if (!moved) return {}
    reorderedDisplay.splice(nextIndex, 0, moved)
    const reorderedInbound = reorderedDisplay.reverse()

    const nextEdges = s.edges.slice()
    inboundIndices.forEach(({ index }, inboundIndex) => {
      const replacement = reorderedInbound[inboundIndex]
      if (replacement) nextEdges[index] = { ...replacement, data: { ...replacement.data, order: inboundIndex } }
    })

    return {
      edges: nextEdges,
      historyPast: appendUndoSnapshot(s),
      historyFuture: [],
    }
  }),
  // 粘贴创建独立节点并保留明确落点及内部布局，清除原 Chat 自动落图身份。
  pasteFromClipboardAt: (pos) => set((s) => {
    if (useUIStore.getState().viewOnly) return {}
    return insertGraphCopy(s, s.clipboard, { source: 'paste', position: pos })
  }),
  // 直接克隆选区到右侧，不读取或覆盖内部及系统剪贴板；一次写入对应一次撤销。
  duplicateSelected: () => set((s) => {
    if (useUIStore.getState().viewOnly) return {}
    return insertGraphCopy(s, getSelectedClipboard(s), { source: 'duplicate' })
  }),
  // 工作流先校验图数据，再按指定落点或当前可见中心整批导入。只读时不修改图和历史。
  importWorkflow: (workflowData, position, context = {}) => set((s) => {
    if (useUIStore.getState().viewOnly) return {}
    return insertGraphCopy(s, sanitizeGraphForCanvas(workflowData), { source: 'workflow', position, context })
  }),
  // 选中全部可选节点和边，沿用已校准的连线。
  selectAll: () => set((s) => ({
    connectionsUnchanged: true,
    nodes: s.nodes.map(n => ({ ...n, selected: n.selectable === false ? false : true })),
    edges: s.edges.map(e => ({ ...e, selected: true })),
  })),
  // 框选收束时一次替换显式选中项，父组可能未被原生选框命中。纯选区变化不写撤销历史。
  selectOnlyNode: (id) => set((s) => ({
    connectionsUnchanged: true,
    nodes: s.nodes.map(node => !!node.selected === (node.id === id) ? node : { ...node, selected: node.id === id }),
    edges: deselectItems(s.edges),
  })),
  // 清空节点和边的选中态，保留引用次序。
  clearSelection: () => set((s) => ({
    connectionsUnchanged: true,
    nodes: deselectItems(s.nodes),
    edges: deselectItems(s.edges),
  })),
  // 反转可选节点和边的选中态，保持禁选节点未选中。
  invertSelection: () => set((s) => ({
    connectionsUnchanged: true,
    nodes: s.nodes.map(n => ({ ...n, selected: n.selectable === false ? false : !n.selected })),
    edges: s.edges.map(e => ({ ...e, selected: !e.selected })),
  })),
  // 手动打组只选中新组并取消选中连线，不重排同层节点；无效操作不写历史。
  addGroupForSelection: (name) => set((s) => {
    if (useUIStore.getState().viewOnly) return {}
    const result = createGroupInNodes(s.nodes, s.nextGroupId, { source: 'selection' }, name)
    if (!result.groupId) return {}
    return {
      nodes: result.nodes,
      edges: deselectItems(s.edges),
      nextGroupId: result.nextGroupId,
      historyPast: appendUndoSnapshot(s),
      historyFuture: [],
    }
  }),
  // 按指定节点建组，保留既有顶层避让和可选的组内网格整理，返回实际组 ID。
  createGroupForNodeIds: (nodeIds, name, options) => {
    let createdGroupId: string | null = null
    set((s) => {
      const result = createGroupInNodes(s.nodes, s.nextGroupId, { source: 'ids', nodeIds, preserveLayout: options?.preserveLayout }, name)
      if (!result.groupId || result.nodes === s.nodes) return {}
      createdGroupId = result.groupId
      const dedup = relayoutSiblingsAlongFlow(result.nodes, s.edges, { kind: 'topLevel' })
      const past = appendUndoSnapshot(s)
      return {
        nodes: dedup,
        nextGroupId: result.nextGroupId,
        historyPast: past,
        historyFuture: [],
      }
    })
    return createdGroupId
  },
  fitGroupToChildren: (groupId, nodeIds) => set((s) => {
    const childIds = Array.isArray(nodeIds) && nodeIds.length
      ? new Set(nodeIds.map((id) => String(id || '').trim()).filter(Boolean))
      : undefined
    const fitted = autoFitSingleGroupNode(s.nodes, groupId, childIds)
    if (fitted === s.nodes) return {}
    const dedup = relayoutSiblingsAlongFlow(fitted, s.edges, { kind: 'topLevel' })
    return { nodes: dedup }
  }),
  // 执行renameGroup用户操作；只读时不修改图和历史。
  renameGroup: (id, name) => set((s) => {
    if (useUIStore.getState().viewOnly) return {}
    const group = s.nodes.find((n) => n.id === id && n.type === 'groupNode')
    const nextName = String(name || '').trim()
    if (!group || !nextName) return {}

    const nextNodes = s.nodes.map((n) =>
      n.id === id
        ? { ...n, data: { ...(n.data || {}), label: nextName } }
        : n,
    )
    const past = appendUndoSnapshot(s)
    return {
      nodes: nextNodes,
      historyPast: past,
      historyFuture: [],
    }
  }),
  // 手动解组只接受一个组，坐标还原、选区清空和撤销快照在同次更新中完成。
  ungroupGroupNode: (id) => set((s) => {
    const ui = useUIStore.getState()
    if (ui.viewOnly || !s.nodes.some(node => node.id === id && node.type === 'groupNode')) return {}
    const nodes = ungroupNodesInGraph(s.nodes, id)
    // 在修改图与撤销栈之前校验，避免界面已解组而接口无法一次保存。
    try {
      checkUngroupCapacity(ui.currentFlow.id, ui.currentProject?.id ?? '', nodes, s.edges)
    } catch (error) {
      toast(error instanceof Error ? error.message : '无法校验解组变更', 'error')
      return s
    }
    return {
      nodes: deselectItems(nodes),
      edges: deselectItems(s.edges),
      historyPast: appendUndoSnapshot(s),
      historyFuture: [],
    }
  }),
  // 执行arrangeGroupChildren用户操作；只读时不修改图和历史。
  arrangeGroupChildren: (groupId, direction, nodeIds) => set((s) => {
    if (useUIStore.getState().viewOnly) return {}
    const arranged = arrangeGroupChildrenInNodes(s.nodes, s.edges, groupId, direction, nodeIds)
    if (arranged === s.nodes) {
      if (s.lastGroupArrangeDirection === direction) return {}
      return { lastGroupArrangeDirection: direction }
    }
    const dedup = relayoutSiblingsAlongFlow(arranged, s.edges, { kind: 'topLevel' })
    const past = appendUndoSnapshot(s)
    return {
      nodes: dedup,
      historyPast: past,
      historyFuture: [],
      lastGroupArrangeDirection: direction,
    }
  }),
  arrangeGroupChildrenByLastDirection: (groupId, nodeIds) => {
    const s = get()
    s.arrangeGroupChildren(groupId, s.lastGroupArrangeDirection, nodeIds)
  },
  // 执行formatTree；只读时拒绝新的编辑或执行命令。
  formatTree: () => {
    if (useUIStore.getState().viewOnly) return
    const s = get()
    const sel = s.nodes.filter(n => n.selected)
    if (sel.length < 2) {
      s.autoLayoutAllDagVertical()
      return
    }
    set((state) => {
      const selected = state.nodes.filter(n => n.selected)
      if (selected.length < 2) return {}
      const selectedIds = new Set(selected.map(n => n.id))
      const edgesBySel = state.edges.filter(e => selectedIds.has(e.source) && selectedIds.has(e.target))
      const { nodes: laidOutSelected, changed } = applyDagTreeLayout(selected, edgesBySel)
      if (!changed) return {}
      const selectedById = new Map(laidOutSelected.map((node) => [node.id, node] as const))
      const updated = state.nodes.map((node) => selectedById.get(node.id) ?? node)
      const past = appendUndoSnapshot(state)
      return { nodes: updated, historyPast: past, historyFuture: [] }
    })
  },
  // 对整张画布执行组内整理与关联块换行，并将本次操作记入撤销历史。
  // 执行autoLayoutAllDagVertical用户操作；只读时不修改图和历史。
  autoLayoutAllDagVertical: () => set((s) => {
    if (useUIStore.getState().viewOnly) return {}
    const { nodes: updated, changed } = organizeCanvasNodes(s.nodes, s.edges)
    if (!changed) return {}
    const past = appendUndoSnapshot(s)
    return { nodes: updated, historyPast: past, historyFuture: [] }
  }),
  // 执行autoLayoutForParent用户操作；只读时不修改图和历史。
  autoLayoutForParent: (parentId) => set((s) => {
    if (useUIStore.getState().viewOnly) return {}
    const nodesInParent = s.nodes.filter(n => (getNodeParentId(n) || null) === parentId)
    if (!nodesInParent.length) return {}
    const idSet = new Set(nodesInParent.map(n => n.id))
    const edgesInScope = s.edges.filter(e => idSet.has(e.source) && idSet.has(e.target))
    const { nodes: laidOutChildren, changed } = applyDagTreeLayout(nodesInParent, edgesInScope)
    if (!changed) return {}
    const laidOutById = new Map(laidOutChildren.map((node) => [node.id, node] as const))
    const updated = s.nodes.map((node) => laidOutById.get(node.id) ?? node)
    const past = appendUndoSnapshot(s)
    return { nodes: updated, historyPast: past, historyFuture: [] }
  }),

})
})
