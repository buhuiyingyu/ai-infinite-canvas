// 统一新增卡片的上游定位、双列避让和网格计算。整批移动仅调整根节点，组内排列只复用网格计算。
import type { Edge, Node } from '@xyflow/react'
import type { CanvasNodeConnections } from './canvasConnections'
import { getNodeAbsRect, getNodeAbsPosition, getNodeSize, getRectBounds, type NodeRect, type NodeSize, type XY } from './utils/nodeBounds'
import { canvasCenter, canvasViewRect } from './canvasViewport'
import { estimateNodeRenderSize } from './nodeSizes'
import { getTaskNodeSchema } from './nodes/taskNodeSchema'
import { getStaticTaskHandles, HANDLE_HORIZONTAL_OFFSET, HANDLE_VERTICAL_OFFSET } from './nodes/taskNodeHelpers'

type CanvasPlacementCursor = { column: 0 | 1; x: number; y: number; rowHeight: number }
export type CanvasPlacementSequence = { slots: Array<{ id: string; next: CanvasPlacementCursor }>; anchor?: XY }
export type CanvasPlacement = {
  mode?: 'exact' | 'auto'
  side?: 'left' | 'right'
  sourceIds?: string[]
  targetId?: string
  anchor?: XY
  gap?: number
  sequenceKey?: string
  sequenceIds?: string[]
  sequence?: CanvasPlacementSequence
}
// 模板、工作流等已有布局只作局部平移，维持原避让边距。
export const CANVAS_CARD_GAP = 32
// 自动新增与组内整理使用相同的画布单位，不随视口缩放或面板宽度调整。
export const CANVAS_GRID_GAP = 80
export const CANVAS_RELATION_GAP = CANVAS_GRID_GAP
// 只记录本页首次落位的游标；节点结果、测量和用户拖动不能改变后续预留位置。
const placementSequences = new Map<string, CanvasPlacementSequence>()

// Job 或上传用正式节点替换占位时只接续游标身份，不能按新结果尺寸重新计算已经预留的行。
export function replaceCanvasPlacementId(previousId: string, nextId: string): void {
  for (const sequence of placementSequences.values()) {
    for (const slot of sequence.slots) if (slot.id === previousId) slot.id = nextId
  }
}

// 找出本批根节点并按提交顺序归集成员。外部父组只参与坐标换算，不算本批的根。
function collectCanvasLayoutGroups(nodes: Node[]) {
  if (nodes.every(node => !node.parentId)) return nodes.map(root => ({ root, members: [root] }))
  const byId = new Map(nodes.map(node => [node.id, node]))
  const groups = nodes
    .filter(node => !node.parentId || !byId.has(node.parentId))
    .map(root => ({ root, members: [] as Node[] }))
  const groupById = new Map(groups.map(group => [group.root.id, group]))

  for (const node of nodes) {
    let group = groupById.get(node.id)
    if (!group) {
      // 成员可能先于组壳到达。缓存已找到的祖先路径，无根的循环关系仍不参与排版。
      const path = new Set<string>()
      let parent = node.parentId
      while (parent && !path.has(parent)) {
        group = groupById.get(parent)
        if (group) break
        path.add(parent)
        parent = byId.get(parent)?.parentId
      }
      if (!group) continue
      for (const id of path) groupById.set(id, group)
      groupById.set(node.id, group)
    }
    group.members.push(node)
  }
  return groups
}

// 以全部明确上游的绝对包围框定位；不借用选区，也不改变来源或组成员的位置。
export function relatedCanvasPosition(nodes: readonly Node[], sourceIds: readonly string[]): XY {
  const byId = new Map(nodes.map(node => [node.id, node]))
  const sources = [...new Set(sourceIds)].map(id => {
    const node = byId.get(id)
    if (!node) throw new Error('来源节点已不存在')
    return node
  })
  const bounds = measureCanvasBounds(sources, byId)
  return { x: bounds.x + bounds.w + CANVAS_RELATION_GAP, y: bounds.y }
}

// 游标只保留相对锚点的距离。第二列单独避让时，换行仍须越过两张卡的实际底边。
function nextCanvasSlot(cursor: CanvasPlacementCursor, rect: NodeRect, anchor: XY, gap: number): CanvasPlacementCursor {
  const y = rect.y - anchor.y
  return cursor.column === 0
    ? { column: 1, x: rect.w + gap, y, rowHeight: rect.h }
    : { column: 0, x: 0, y: Math.max(cursor.y + cursor.rowHeight, y + rect.h) + gap, rowHeight: 0 }
}

const firstSlot: CanvasPlacementCursor = { column: 0, x: 0, y: 0, rowHeight: 0 }

// 页面重新加载后只读取同一序列的末行。旧卡不重排，非本序列的卡片仅作为障碍。
function recoverCanvasSequence(existing: readonly Node[], anchor: XY, sourceIds: string[], options: CanvasPlacement): CanvasPlacementSequence {
  const sequence: CanvasPlacementSequence = { slots: [] }
  const { targetId, sequenceIds } = options
  if (!sourceIds.length && !targetId && !sequenceIds && options.mode !== 'auto') return sequence
  const byId = new Map(existing.map(node => [node.id, node]))
  const checklist = new Set(sequenceIds)
  const centered = options.mode === 'auto' && !sourceIds.length && !targetId
  const candidates = []
  // 清单节点按正式项次序取回，避免保存图中的节点顺序影响无来源清单的锚点。
  const members = sequenceIds && !sourceIds.length && !targetId ? sequenceIds.map(id => byId.get(id)) : existing
  for (const node of members) {
    if (!node || node.hidden || node.type === 'groupNode') continue
    const links = node.data.connections as CanvasNodeConnections | undefined
    if (targetId) {
      if (!links?.outgoing.some(ref => ref.id === targetId)) continue
    } else if (links?.incoming.length) {
      // 必须整组上游相同。只共享一条入线，或者仅在画布上相邻，都不能共用行号。
      if (!sourceIds.length) continue
      const incoming = new Set(links.incoming.map(ref => ref.id))
      if (incoming.size !== sourceIds.length || !sourceIds.every(id => incoming.has(id))) continue
    } else if (!checklist.has(node.id) && !(centered && !node.parentId && node.type === 'taskNode')) continue
    const rect = getNodeAbsRect(node, byId)
    candidates.push({ id: node.id, rect, edge: targetId ? rect.x + rect.w : rect.x })
  }

  // 普通新增没有业务关联，先按卡片中心找首格，允许本次新增卡片与首张宽高不同。
  if (!sourceIds.length && !targetId) {
    const first = centered
      ? candidates.find(({ rect }) => Math.abs(rect.x + rect.w / 2 - anchor.x) < 1 && Math.abs(rect.y + rect.h / 2 - anchor.y) < 1)
      : candidates[0]
    if (!first) return sequence
    sequence.anchor = { x: first.rect.x, y: first.rect.y }
    anchor = sequence.anchor
  }
  // 按绝对坐标判断行列，不依赖后端返回顺序。允许序列化及组坐标换算产生的亚像素误差。
  const rows = candidates.filter(item => item.rect.y >= anchor.y - 1).sort((a, b) => a.rect.y - b.rect.y || a.edge - b.edge)
  const gap = options.gap ?? CANVAS_GRID_GAP
  if (centered) {
    // 没有连线证据时只能逐格匹配，远处同一列的独立节点不能把新卡带离当前区域。
    let cursor = firstSlot
    for (const { id, rect } of rows) {
      if (Math.abs(rect.x - anchor.x - cursor.x) >= 1 || Math.abs(rect.y - anchor.y - cursor.y) >= 1) continue
      cursor = nextCanvasSlot(cursor, rect, anchor, gap)
      sequence.slots.push({ id, next: cursor })
    }
    return sequence
  }
  const first = rows.filter(item => Math.abs(item.edge - anchor.x) < 1).at(-1)
  if (!first) return sequence
  const next = nextCanvasSlot(firstSlot, first.rect, anchor, gap)
  sequence.slots.push({ id: first.id, next })
  const secondX = anchor.x + (targetId ? -next.x : next.x)
  const second = rows.find(item => item.rect.y >= first.rect.y - 1 && Math.abs(item.edge - secondX) < 1)
  if (second) sequence.slots.push({ id: second.id, next: nextCanvasSlot(next, second.rect, anchor, gap) })
  return sequence
}

// 双列按提交顺序追加。左侧参考以目标左方的锚点为右边界，由近至远镜像放置。
export function layoutCanvasInsertion(nodes: Node[], anchor: XY, options: {
  existing?: readonly Node[]; sequence?: CanvasPlacementSequence; gap?: number; avoidExisting?: boolean; left?: boolean
} = {}): Node[] {
  const sequence = options.sequence ?? { slots: [] }
  let cursor = sequence.slots.at(-1)?.next ?? firstSlot
  const byId = new Map([...(options.existing ?? []), ...nodes].map(node => [node.id, node]))
  const ids = new Set(nodes.map(node => node.id))
  const gap = options.gap ?? CANVAS_GRID_GAP
  // 缩放或组坐标换算会留下浮点尾差。刚好间隔一格时不能误判相交，把第二张推到下一行。
  const collisionGap = gap - 1e-6
  // 由上到下扫描，每次越过相交卡片后无需回头，也不受视口高度或缩放限制。
  const occupied = options.avoidExisting ? (options.existing ?? [])
    .filter(node => !ids.has(node.id) && !node.hidden && node.type !== 'groupNode')
    .map(node => getNodeAbsRect(node, byId)).sort((a, b) => a.y - b.y) : []
  const positions = new Map<string, XY>()
  for (const { root, members } of collectCanvasLayoutGroups(nodes)) {
    const bounds = measureCanvasBounds(members, byId)
    const x = options.left ? anchor.x - cursor.x - bounds.w : anchor.x + cursor.x
    const target = { ...bounds, x, y: anchor.y + cursor.y }
    for (const fixed of occupied) {
      if (overlaps(target, fixed, collisionGap)) target.y = fixed.y + fixed.h + gap
    }
    positions.set(root.id, { x: root.position.x + target.x - bounds.x, y: root.position.y + target.y - bounds.y })
    cursor = nextCanvasSlot(cursor, target, anchor, gap)
    sequence.slots.push({ id: root.id, next: cursor })
  }
  return nodes.map(node => positions.has(node.id) ? { ...node, position: positions.get(node.id)! } : node)
}

// 按来源集合、参考目标或独立批次续排；无来源清单冻结首个锚点，撤销尾项不占位。
function placeRelatedCanvasNodes(existing: readonly Node[], incoming: Node[], options: CanvasPlacement): Node[] {
  const sourceIds = [...new Set(options.sourceIds ?? [])].sort()
  const ids = new Set(existing.map(node => node.id))
  // 异步入口即使冻结了坐标，也必须复核来源仍存在，不能用旧位置绕过删除保护。
  if (sourceIds.some(id => !ids.has(id))) throw new Error('来源节点已不存在')
  if (options.targetId && !ids.has(options.targetId)) throw new Error('参考目标已不存在')
  const anchor = options.anchor ?? (sourceIds.length ? relatedCanvasPosition(existing, sourceIds) : canvasCenter({ w: 0, h: 0 }))
  const layout = { existing, gap: options.gap, left: !!options.targetId,
    avoidExisting: sourceIds.length > 0 || !!options.targetId || options.mode === 'auto' }
  if (options.sequence) return layoutCanvasInsertion(incoming, anchor, { ...layout, sequence: options.sequence })
  const key = options.targetId ? 'reference:' + options.targetId : sourceIds.length ? JSON.stringify(sourceIds) : options.sequenceKey!
  // 仅保留当前画布仍有成员的序列；记录不进入节点、撤销历史或持久化格式。
  for (const [savedKey, sequence] of placementSequences) {
    sequence.slots = sequence.slots.filter(slot => ids.has(slot.id))
    if (!sequence.slots.length) placementSequences.delete(savedKey)
  }
  const sequence = placementSequences.get(key) ?? recoverCanvasSequence(existing, anchor, sourceIds, options)
  // 独立新卡的首格保留就近避让，避免已有内容把可见中心的首次创建推到屏外。
  if (options.mode === 'auto' && !sourceIds.length && !options.targetId && !sequence.slots.length) {
    const placed = placeNewCanvasNodes(existing, incoming)
    const first = placed[0]
    sequence.anchor = { ...first.position }
    const bounds = { ...first.position, ...getNodeSize(first) }
    sequence.slots.push({ id: first.id, next: nextCanvasSlot(firstSlot, bounds, sequence.anchor, options.gap ?? CANVAS_GRID_GAP) })
    placementSequences.set(key, sequence)
    return placed
  }
  const origin = sourceIds.length || options.targetId ? anchor : (sequence.anchor ??= anchor)
  const placed = layoutCanvasInsertion(incoming, origin, { ...layout, sequence })
  placementSequences.set(key, sequence)
  return placed
}

// 自动新增优先取直接入线，再用操作来源。单张居中新增只在同一可见中心续排，工作流不走此入口。
export function placeConnectedCanvasNodes(existing: readonly Node[], incoming: Node[], connections: Pick<Edge, 'source' | 'target'>[], options: CanvasPlacement = {}): Node[] {
  if (options.mode === 'exact' || options.side === 'left') return placeNewCanvasNodes(existing, incoming, options)
  if (!connections.length) {
    if (options.mode === 'auto' && !options.sourceIds?.length && !options.sequence && !options.sequenceKey
      && incoming.length === 1 && !incoming[0].parentId && incoming[0].type !== 'groupNode') {
      const { x, y } = incoming[0].position
      const { w, h } = getNodeSize(incoming[0])
      const anchor = { x: x + w / 2, y: y + h / 2 }
      return placeRelatedCanvasNodes(existing, incoming, { ...options, anchor,
        sequenceKey: JSON.stringify(['center', Math.round(anchor.x), Math.round(anchor.y)]) })
    }
    return placeNewCanvasNodes(existing, incoming, options)
  }
  const pending = collectCanvasLayoutGroups(incoming)
  const sources = new Map(pending.map(({ root }) => [root.id, new Set<string>()]))
  for (const edge of connections) sources.get(edge.target)?.add(edge.source)
  if (!pending.some(({ root }) => sources.get(root.id)!.size)) return placeNewCanvasNodes(existing, incoming, options)

  const available = [...existing]
  const availableIds = new Set(existing.map(node => node.id))
  const placed = new Map<string, Node>()
  // 保持原来的提交优先级，每次取第一组已具备全部上游的节点。
  const queue = pending.map(({ root, members }) => ({ members, sourceIds: [...sources.get(root.id)!] }))
  while (queue.length) {
    const index = queue.findIndex(group => group.sourceIds.every(id => availableIds.has(id)))
    if (index < 0) throw new Error('新增节点的上游缺失或存在循环依赖')
    const [{ members, sourceIds }] = queue.splice(index, 1)
    // 有入线时丢弃整批的操作锚点和无来源游标，防止不同上游的卡片挤进同一序列。
    const result = placeNewCanvasNodes(available, members, sourceIds.length ? { sourceIds, gap: options.gap } : options)
    for (const node of result) {
      placed.set(node.id, node)
      available.push(node)
      availableIds.add(node.id)
    }
  }
  return incoming.map(node => placed.get(node.id)!)
}

// 抽线创建时以新节点对应端口对齐松手点，尺寸只用于前端预布局。
export function positionAtCanvasHandle(kind: string, handleId: string | null | undefined, point: XY): XY {
  const handles = getStaticTaskHandles(getTaskNodeSchema(kind).handles)
  const all = [...handles.targets, ...handles.sources]
  const handle = all.find(item => item.id === handleId)
  if (!handle) return point
  const side = handle.pos ?? (handles.targets.includes(handle) ? 'left' : 'right')
  const siblings = all.filter(item => (item.pos ?? (handles.targets.includes(item) ? 'left' : 'right')) === side)
  const ratio = (siblings.indexOf(handle) + 1) / (siblings.length + 1)
  const size = estimateNodeRenderSize({ kind })
  const offset = side === 'left' ? { x: -HANDLE_HORIZONTAL_OFFSET, y: size.h * ratio }
    : side === 'right' ? { x: size.w + HANDLE_HORIZONTAL_OFFSET, y: size.h * ratio }
    : side === 'top' ? { x: size.w * ratio, y: -HANDLE_VERTICAL_OFFSET }
    : { x: size.w * ratio, y: size.h + HANDLE_VERTICAL_OFFSET }
  return { x: point.x - offset.x, y: point.y - offset.y }
}

// 只移动批次根节点，完整组成员保留相对坐标。
export function translateCanvasBatch(nodes: Node[], offset: XY): Node[] {
  if (!offset.x && !offset.y) return nodes
  const ids = new Set(nodes.map(node => node.id))
  return nodes.map(node => node.parentId && ids.has(node.parentId) ? node : {
    ...node, position: { x: node.position.x + offset.x, y: node.position.y + offset.y },
  })
}

// 获取整批显示范围；外部父组只参与绝对坐标换算。
export function canvasBatchBounds(nodes: readonly Node[], existing: readonly Node[] = []): NodeRect {
  return measureCanvasBounds(nodes, new Map([...existing, ...nodes].map(node => [node.id, node])))
}

// 摆放时仅统计可见成员，仍借助完整索引换算嵌套组的绝对坐标。
function measureCanvasBounds(nodes: readonly Node[], byId: Map<string, Node>): NodeRect {
  return getRectBounds(nodes.filter(node => !node.hidden).map(node => getNodeAbsRect(node, byId)))
}

// 按行高或列宽累计起点，组内从留白处开始，整批摆放从零开始。
function gridOffsets(sizes: number[], gap: number, padding?: number): number[] {
  const offsets = [padding ?? 0]
  for (let i = 1; i < sizes.length; i++) {
    const previous = offsets[i - 1]
    const size = sizes[i - 1]
    // 保留两种入口原有的加法顺序，避免小数尺寸累加后产生细微的坐标差异。
    offsets.push(padding === undefined ? previous + size + gap : previous + (size + gap))
  }
  return offsets
}

// 只计算非空网格的行列尺寸和起点，列数及整体对齐方式由各入口决定。
export function getCanvasGridTracks(sizes: readonly NodeSize[], columns: number, gap: number, padding?: number) {
  const minimum = padding === undefined ? -Infinity : 0
  const widths = Array.from({ length: columns }, () => minimum)
  const heights = Array.from({ length: Math.ceil(sizes.length / columns) }, () => minimum)
  sizes.forEach((size, index) => {
    const col = index % columns
    const row = Math.floor(index / columns)
    widths[col] = Math.max(widths[col], size.w)
    heights[row] = Math.max(heights[row], size.h)
  })
  return { widths, heights, colOffsets: gridOffsets(widths, gap, padding), rowOffsets: gridOffsets(heights, gap, padding) }
}

// 独立批次默认双列，每列取最大宽、每行取最大高。居中时只平移整批，组内结构保持不变。
export function layoutCanvasBatch(nodes: Node[], anchor: XY, options: { columns?: 1 | 2; align?: 'start' | 'center' | 'left'; gap?: number } = {}): Node[] {
  const gap = options.gap ?? CANVAS_GRID_GAP
  const groups = collectCanvasLayoutGroups(nodes)
  if (!groups.length) return nodes
  const sizes = groups.map(({ members }) => canvasBatchBounds(members))
  const columns = Math.min(options.columns ?? 2, groups.length)
  const { widths, heights, colOffsets, rowOffsets } = getCanvasGridTracks(sizes, columns, gap)
  const width = widths.reduce((sum, value) => sum + value, 0) + (columns - 1) * gap
  const height = heights.reduce((sum, value) => sum + value, 0) + (heights.length - 1) * gap
  const origin = { x: anchor.x - (options.align === 'center' ? width / 2 : options.align === 'left' ? width : 0), y: anchor.y - (options.align === 'center' ? height / 2 : 0) }
  const positions = new Map(groups.map(({ root }, index) => [root.id, {
    x: origin.x + colOffsets[index % columns] + root.position.x - sizes[index].x,
    y: origin.y + rowOffsets[Math.floor(index / columns)] + root.position.y - sizes[index].y,
  }]))
  return nodes.map(node => positions.has(node.id) ? { ...node, position: positions.get(node.id)! } : node)
}

// 检查包含间距的相交；组壳由调用方排除，实际成员仍参与占用判断。
function overlaps(a: NodeRect, b: NodeRect, gap = CANVAS_CARD_GAP): boolean {
  return a.x < b.x + b.w + gap && a.x + a.w + gap > b.x && a.y < b.y + b.h + gap && a.y + a.h + gap > b.y
}

// 明确落点优先；关联新增固定双列向下避让，其余自动入口继续使用有界局部避让。
export function placeNewCanvasNodes(existing: readonly Node[], incoming: Node[], options: CanvasPlacement = {}): Node[] {
  if (!incoming.length || options.mode === 'exact') return incoming
  if (options.targetId || options.sourceIds?.length || options.sequenceKey || options.sequence) return placeRelatedCanvasNodes(existing, incoming, options)
  if (!existing.length) return incoming
  const ids = new Set(incoming.map(node => node.id))
  const byId = new Map([...existing, ...incoming].map(node => [node.id, node]))
  // 容器正常包住成员；隐藏卡片不占用可见布局。
  const visible = (node: Node) => !node.hidden && node.type !== 'groupNode'
  const occupied = existing.filter(node => !ids.has(node.id) && visible(node)).map(node => getNodeAbsRect(node, byId))
  const moving = incoming.filter(visible).map(node => getNodeAbsRect(node, byId))
  const view = canvasViewRect()
  const limit = { x: view?.w ?? 1600, y: view?.h ?? 1000 }
  const candidates: XY[] = [{ x: 0, y: 0 }]
  const seen = new Set(['0,0'])
  // 候选位于相交卡片边缘，避免小步扫描把预算耗在一张宽卡片内部。
  const add = (point: XY) => {
    const key = `${point.x},${point.y}`
    if (candidates.length >= 64 || seen.has(key) || Math.abs(point.x) > limit.x || Math.abs(point.y) > limit.y
      || (options.side === 'right' && point.x < 0) || (options.side === 'left' && point.x > 0)) return
    seen.add(key); candidates.push(point)
  }
  let best = candidates[0], bestScore = Infinity
  for (let index = 0; index < candidates.length; index++) {
    const offset = candidates[index]
    let score = 0
    for (const rect of moving) for (const fixed of occupied) {
      const moved = { ...rect, x: rect.x + offset.x, y: rect.y + offset.y }
      if (!overlaps(moved, fixed)) continue
      const area = Math.max(0, Math.min(moved.x + moved.w, fixed.x + fixed.w) - Math.max(moved.x, fixed.x))
        * Math.max(0, Math.min(moved.y + moved.h, fixed.y + fixed.h) - Math.max(moved.y, fixed.y))
      score += area / Math.max(1, Math.min(rect.w * rect.h, fixed.w * fixed.h)) + 0.001
      add({ x: offset.x, y: fixed.y + fixed.h + CANVAS_CARD_GAP - rect.y })
      add({ x: offset.x, y: fixed.y - rect.h - CANVAS_CARD_GAP - rect.y })
      add({ x: fixed.x + fixed.w + CANVAS_CARD_GAP - rect.x, y: offset.y })
      add({ x: fixed.x - rect.w - CANVAS_CARD_GAP - rect.x, y: offset.y })
      // 极密区域仍提供小幅露出标题的退路。
      add({ x: offset.x, y: offset.y + CANVAS_CARD_GAP })
    }
    if (!score) return translateCanvasBatch(incoming, offset)
    if (score < bestScore) { best = offset; bestScore = score }
    candidates.splice(index + 1, candidates.length - index - 1, ...candidates.slice(index + 1).sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y)))
  }
  return translateCanvasBatch(incoming, best)
}

// 有明确来源的输出放右侧、输入放左侧；绝对坐标适用于顶层落图。
export function adjacentCanvasPosition(nodes: readonly Node[], sourceId: string, side: 'left' | 'right' = 'right', width = 420): XY {
  const source = nodes.find(node => node.id === sourceId)
  if (!source) throw new Error('来源节点已不存在')
  const position = getNodeAbsPosition(source, new Map(nodes.map(node => [node.id, node])))
  return { x: side === 'right' ? position.x + getNodeSize(source).w + CANVAS_RELATION_GAP : position.x - width - CANVAS_RELATION_GAP, y: position.y }
}

// 明确关联创建继承来源父组，先在绝对坐标排布，再换回组内坐标；全局新增不调用此函数。
export function inheritCanvasParent(nodes: readonly Node[], sourceId: string, incoming: Node[]): Node[] {
  const parentId = nodes.find(node => node.id === sourceId)?.parentId
  const parent = nodes.find(node => node.id === parentId)
  if (!parent) return incoming
  const origin = getNodeAbsPosition(parent, new Map(nodes.map(node => [node.id, node])))
  return incoming.map(node => node.parentId ? node : { ...node, parentId, position: { x: node.position.x - origin.x, y: node.position.y - origin.y } })
}

// 节点按钮复用来源右侧双列与当前父组换算；异步入口可冻结绝对锚点。
export function adjacentCanvasNodeOptions(nodes: readonly Node[], sourceId: string, position = adjacentCanvasPosition(nodes, sourceId)) {
  const [node] = inheritCanvasParent(nodes, sourceId, [{ id: '', position, data: {} }])
  return { position: node.position, parentId: node.parentId, placement: { sourceIds: [sourceId], anchor: position } }
}
