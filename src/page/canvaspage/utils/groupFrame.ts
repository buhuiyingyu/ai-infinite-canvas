// 统一计算多选预览、批量连线、正式建组和已有组自适应使用的画布边界。
import type { Node } from '@xyflow/react'
import { HANDLE_HORIZONTAL_OFFSET } from '../nodes/taskNodeHelpers'
import { getNodeAbsRect, getRectBounds, type NodeRect } from './nodeBounds'

export const GROUP_PADDING = 20
// 左右加号中心位于节点外侧，完整的 26px 热区外仍须保留组内留白。
const GROUP_HORIZONTAL_PADDING = GROUP_PADDING + HANDLE_HORIZONTAL_OFFSET + 26 / 2
const GROUP_MIN_WIDTH = 160
const GROUP_MIN_HEIGHT = 90

// 成员矩形必须使用同一坐标系；空集合或无效边界不能生成组框。
export function calculateGroupFrame(rects: readonly NodeRect[]): NodeRect | null {
  if (!rects.length) return null
  const { x, y, w, h } = getRectBounds(rects)
  if (![x, y, w, h].every(Number.isFinite)) return null
  return {
    x: x - GROUP_HORIZONTAL_PADDING,
    y: y - GROUP_PADDING,
    w: Math.max(GROUP_MIN_WIDTH, w + GROUP_HORIZONTAL_PADDING * 2),
    h: Math.max(GROUP_MIN_HEIGHT, h + GROUP_PADDING * 2),
  }
}

// 工具栏和快捷键共用整份选区判断，不能忽略混选的组壳后只打包剩下的普通节点。
export function canGroupSelection(selected: readonly Node[]): boolean {
  return selected.length >= 2 && selected.every(node => node.type !== 'groupNode' && !node.parentId?.trim())
}

// 选框和批量加号共用绝对坐标及边距，多个组壳也能独立形成会话选区。
export function getSelectionLayout(nodes: readonly Node[]) {
  const selected = nodes.filter(node => node.selected)
  if (selected.length < 2) return null
  // 跨组时须包含未选中的父组，才能把各成员的位置换算到同一坐标系。
  const byId = new Map(nodes.map(node => [node.id, node]))
  const rects = selected.map(node => ({ node, ...getNodeAbsRect(node, byId) }))
  const members = rects.filter(({ node }) => node.type !== 'groupNode')
  if (rects.length !== members.length) {
    // 组壳已有留白，仅给额外选中的组外卡片补足边距。
    const groups = rects.filter(({ node }) => node.type === 'groupNode')
    const groupIds = new Set(groups.map(({ node }) => node.id))
    const outside = calculateGroupFrame(members.filter(({ node }) => !node.parentId || !groupIds.has(node.parentId)))
    const slot = groups.length > 1 ? 'groups' : 'nodes'
    return { rects, frame: getRectBounds(outside ? [...groups, outside] : groups), canGroup: false, slot } as const
  }
  const frame = calculateGroupFrame(members)
  return frame ? { rects, frame, canGroup: canGroupSelection(selected), slot: 'nodes' } as const : null
}

export type SelectionLayout = NonNullable<ReturnType<typeof getSelectionLayout>>
