// 计算画布顶层关联块及逐行摆放位置，所有距离均为画布坐标。
export type OrganizeBlock = { id: string; width: number; height: number }

export const ORGANIZE_BLOCK_GAP = 220
export const ORGANIZE_MIN_ROW_WIDTH = 1800
export const ORGANIZE_MAX_ROW_WIDTH = 5200

// 将顶层节点按无向连通关系分块；单独节点保留为单块，输入顺序决定摆放顺序。
export function collectConnectedBlocks(ids: string[], edges: Array<{ source: string; target: string }>): string[][] {
  const neighbors = new Map(ids.map((id) => [id, new Set<string>()]))
  for (const { source, target } of edges) {
    if (source === target || !neighbors.has(source) || !neighbors.has(target)) continue
    neighbors.get(source)!.add(target)
    neighbors.get(target)!.add(source)
  }
  const visited = new Set<string>()
  const blocks: string[][] = []
  for (const id of ids) {
    if (visited.has(id)) continue
    const block: string[] = []
    const pending = [id]
    visited.add(id)
    for (let index = 0; index < pending.length; index += 1) {
      const current = pending[index]
      block.push(current)
      for (const next of neighbors.get(current) ?? []) {
        if (visited.has(next)) continue
        visited.add(next)
        pending.push(next)
      }
    }
    blocks.push(block)
  }
  return blocks
}

// 根据全部块的外框面积估算目标行宽，并限制在画布可读范围内。
export function estimateOrganizeRowWidth(blocks: OrganizeBlock[]): number {
  const area = blocks.reduce((sum, block) => sum + Math.max(0, block.width) * Math.max(0, block.height), 0)
  return Math.max(ORGANIZE_MIN_ROW_WIDTH, Math.min(ORGANIZE_MAX_ROW_WIDTH, Math.sqrt(area * 1.2)))
}

// 顺序摆放完整块；超过行宽的单块独占一行，行间和块间都留固定距离。
export function placeOrganizeBlocks(blocks: OrganizeBlock[], start: { x: number; y: number }): Map<string, { x: number; y: number }> {
  const targetWidth = estimateOrganizeRowWidth(blocks)
  const positions = new Map<string, { x: number; y: number }>()
  let rowWidth = 0
  let rowHeight = 0
  let rowY = start.y
  for (const block of blocks) {
    const nextWidth = rowWidth === 0 ? block.width : rowWidth + ORGANIZE_BLOCK_GAP + block.width
    if (rowWidth > 0 && nextWidth > targetWidth) {
      rowY += rowHeight + ORGANIZE_BLOCK_GAP
      rowWidth = 0
      rowHeight = 0
    }
    const x = start.x + (rowWidth === 0 ? 0 : rowWidth + ORGANIZE_BLOCK_GAP)
    positions.set(block.id, { x, y: rowY })
    rowWidth = x - start.x + block.width
    rowHeight = Math.max(rowHeight, block.height)
  }
  return positions
}
