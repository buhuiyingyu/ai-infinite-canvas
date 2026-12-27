// 首页装饰拖动的几何计算：预留旋转、放大和悬停空间，并在区域内换算相对位置。
export type DecorationPoint = { x: number; y: number }
export type DecorationBounds = { left: number; top: number; right: number; bottom: number }
export type DecorationLimits = { minX: number; maxX: number; minY: number; maxY: number }

// 同时容纳静止倾角、拖动放大及悬停抬升，避免松手恢复倾角后越过边界；区域过小时返回 null。
export function getDecorationLimits(bounds: DecorationBounds, width: number, height: number, angle: number, scale: number, lift: number): DecorationLimits | null {
  const radians = Math.abs(angle) * Math.PI / 180
  const extraX = (Math.max(width * Math.cos(radians) + height * Math.sin(radians), width * scale) - width) / 2
  const extraY = (Math.max(height * Math.cos(radians) + width * Math.sin(radians), height * scale) - height) / 2
  const limits = { minX: bounds.left + extraX, maxX: bounds.right - width - extraX, minY: bounds.top + extraY + lift, maxY: bounds.bottom - height - extraY }
  return limits.maxX < limits.minX || limits.maxY < limits.minY ? null : limits
}

// 将模块左上角限制在完整外框可容纳的范围内。
export function clampDecorationPosition(point: DecorationPoint, limits: DecorationLimits): DecorationPoint {
  return { x: Math.min(limits.maxX, Math.max(limits.minX, point.x)), y: Math.min(limits.maxY, Math.max(limits.minY, point.y)) }
}

// 将已限位的坐标转为区域内比例；某轴没有移动空间时沿用该轴之前的比例。
export function getDecorationFraction(point: DecorationPoint, limits: DecorationLimits, previous: DecorationPoint = { x: 0.5, y: 0.5 }): DecorationPoint {
  return { x: limits.maxX > limits.minX ? (point.x - limits.minX) / (limits.maxX - limits.minX) : previous.x, y: limits.maxY > limits.minY ? (point.y - limits.minY) / (limits.maxY - limits.minY) : previous.y }
}

// 按新的可用空间恢复相对位置，使侧栏切换或窗口变化后仍留在同一区域。
export function resolveDecorationPosition(fraction: DecorationPoint, limits: DecorationLimits): DecorationPoint {
  return { x: limits.minX + fraction.x * (limits.maxX - limits.minX), y: limits.minY + fraction.y * (limits.maxY - limits.minY) }
}
