// 计算新增节点和手动定位的视口，只读取布局，不修改节点或历史。
import type { Node, Viewport } from '@xyflow/react'
import { getNodeAbsRect, getRectBounds, type NodeRect } from './utils/nodeBounds'

// 用同一套屏幕边界判断区分真实裁切和进入预留边距，保留贴边时仍算可见的规则。
function fitsInView(bounds: NodeRect, area: NodeRect, current: Viewport): boolean {
  return bounds.x * current.zoom + current.x >= area.x && (bounds.x + bounds.w) * current.zoom + current.x <= area.x + area.w
    && bounds.y * current.zoom + current.y >= area.y && (bounds.y + bounds.h) * current.zoom + current.y <= area.y + area.h
}

// 新增和手动定位共用适配计算。可复用本帧查找目标时的全图索引，目标尺寸仍取传入的最新测量。
export function newNodeFocusViewport(allNodes: Node[] | Map<string, Node>, targets: Node[], screen: NodeRect, current: Viewport,
  related?: Node, showAll = false, options: { chatExpanded?: boolean; onlyIfClipped?: boolean } = {}): { viewport: Viewport | null; overflow: boolean } {
  if (!targets.length || screen.w <= 0 || screen.h <= 0) return { viewport: null, overflow: false }
  const byId = Array.isArray(allNodes) ? new Map(allNodes.map(node => [node.id, node])) : allNodes
  const rects = targets.map(node => getNodeAbsRect(node, byId))
  let bounds = getRectBounds(rects)
  const multiple = targets.length > 1
  // 结果进入预留边距仍算可见，避免图片展开时无谓的二次居中。
  if (options.onlyIfClipped && fitsInView(bounds, screen, current)) return { viewport: null, overflow: false }
  const padding = Math.min(48, screen.w / 4, screen.h / 4)
  // 聊天面板挤占宽度时，把原尺寸以外的剩余宽度一半用于放大，另一半平分到左右。
  const paddingX = options.chatExpanded && showAll && !multiple
    ? Math.min(padding, Math.max(16, (screen.w - bounds.w) / 4)) : padding
  const area = { x: screen.x + paddingX, y: screen.y + padding, w: screen.w - paddingX * 2, h: screen.h - padding * 2 }
  // 标题和操作条使用外围留白；尺寸只来自现有测量或展示估算。
  const fit = (rect: NodeRect) => Math.min(area.w / Math.max(1, rect.w), area.h / Math.max(1, rect.h))
  const visible = !showAll && fitsInView(bounds, area, current)
  if (!showAll && multiple && visible) return { viewport: null, overflow: false }
  // 批次完整展示优先，不用手动缩放的 10% 下限截断；setViewport 可直接应用该倍率。
  const fitZoom = fit(bounds)
  const zoom = showAll ? (multiple ? Math.min(8, fitZoom) : Math.max(0.1, Math.min(8, fitZoom))) : multiple ? Math.min(1.2, fitZoom)
    : Math.max(current.zoom, Math.min(1.2, fitZoom))
  const overflow = fitZoom < zoom
  if (!showAll && zoom === current.zoom && visible) return { viewport: null, overflow }
  // 来源仅在相同比例能一并显示时纳入，不为兼顾旧节点牺牲新节点的可读比例。
  if (!showAll && targets.length === 1 && related && !related.hidden) {
    const together = getRectBounds([rects[0], getNodeAbsRect(related, byId)])
    if (fit(together) >= zoom) bounds = together
  }
  return { overflow, viewport: { zoom,
    x: area.x + Math.max(0, (area.w - bounds.w * zoom) / 2) - bounds.x * zoom,
    y: area.y + Math.max(0, (area.h - bounds.h * zoom) / 2) - bounds.y * zoom,
  } }
}
