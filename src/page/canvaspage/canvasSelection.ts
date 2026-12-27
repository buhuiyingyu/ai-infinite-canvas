// 区分显式选中项与框选结束时可合并的单一目标，避免改变点选和拖动语义。
import type { Node } from '@xyflow/react'

// 工具条与快捷键按相同的显式选区判断单组，组内隐含成员不重复计数。
export function getCanvasSelection(nodes: readonly Node[]) {
  const selectedNodeIds: string[] = []
  const selectedGroupIds: string[] = []
  for (const node of nodes) {
    if (!node.selected) continue
    selectedNodeIds.push(node.id)
    if (node.type === 'groupNode') selectedGroupIds.push(node.id)
  }
  const singleGroupId = selectedNodeIds.length === 1 ? selectedGroupIds[0] ?? null : null
  return { selectedNodeIds, selectedGroupIds, singleGroupId }
}

// 仅在框选松手时折叠单卡、单组或同组全部成员。跨组和部分成员保留原生多选。
export function getMarqueeTarget(nodes: readonly Node[]): string | null {
  const selected = nodes.filter(node => node.selected)
  if (selected.length === 1) return selected[0].id
  const shell = selected.find(node => node.type === 'groupNode')
  const groupId = shell?.id ?? selected[0]?.parentId
  if (!groupId || selected.some(node => node !== shell && (node.type === 'groupNode' || node.parentId !== groupId))) return null
  if (shell) return groupId
  const parent = nodes.find(node => node.id === groupId && node.type === 'groupNode')
  if (!parent || parent.selectable === false || nodes.some(node => node.parentId === groupId && !node.selected)) return null
  return groupId
}
