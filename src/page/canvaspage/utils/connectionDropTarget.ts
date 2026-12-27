// 按屏幕实际命中区域查找连线端口，供拖线预览和松手提交共用。
type ScreenPoint = { x: number; y: number }

// 只接受元素自身边界内的落点，不把阴影或溢出的子元素算进热区。
function containsPoint(element: HTMLElement, point: ScreenPoint): boolean {
  const rect = element.getBoundingClientRect()
  return rect.width > 0 && rect.height > 0 && point.x >= rect.left && point.x <= rect.right
    && point.y >= rect.top && point.y <= rect.bottom
}

// 只读取最上层命中的加号或卡片；被遮挡的卡片和透明节点外框不能成为候选。
export function getConnectionDropHandles(
  root: HTMLElement | null,
  point: ScreenPoint,
  direction: 'source' | 'target',
  preferredType: string | null,
): HTMLElement[] {
  if (!root) return []
  const hit = root.ownerDocument.elementFromPoint(point.x, point.y)
  if (!hit || !root.contains(hit)) return []
  const handle = hit.closest<HTMLElement>('.react-flow__handle')
  const shell = hit.closest<HTMLElement>('.canvas-node-shell')
  const node = hit.closest<HTMLElement>('.react-flow__node')
  if (!node) return []
  // 端口优先且不回退到整卡，防止松在错误方向或禁用加号时改连别的端口。
  const candidates = handle
    ? containsPoint(handle, point) ? [handle] : []
    : shell && containsPoint(shell, point)
      ? Array.from(node.querySelectorAll<HTMLElement>(`.react-flow__handle.${direction}`))
      : []
  return candidates.filter(element => {
    const style = getComputedStyle(element)
    const rect = element.getBoundingClientRect()
    return element.classList.contains(direction) && element.classList.contains('connectableend')
      && !element.classList.contains('tc-handle--wide')
      && element.getAttribute('aria-hidden') !== 'true' && element.getAttribute('aria-disabled') !== 'true'
      && style.visibility !== 'hidden' && style.display !== 'none' && rect.width > 0 && rect.height > 0
  }).sort((a, b) => {
    // 仅在已命中的同一卡片内按类型选端口，不按距离搜索其他节点。
    const rank = (element: HTMLElement) => {
      const type = element.getAttribute('data-handle-type')
      return !preferredType || type === preferredType ? 0 : !type || type === 'any' ? 1 : 2
    }
    return rank(a) - rank(b)
  })
}
