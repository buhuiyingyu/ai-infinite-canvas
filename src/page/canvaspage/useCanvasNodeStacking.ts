// 维护当前画布的节点绘制顺序。只保存身份与组归属，始终使用 Store 提供的最新节点对象。
import { useCallback, useLayoutEffect, useMemo, useState } from 'react'
import type { Node } from '@xyflow/react'
import { useUIStore } from '@/stores/uiStore'

type Entry = Pick<Node, 'id' | 'parentId'>

// 同级卡片移动到同级末尾；移动组时连同直属成员一起移动，保持父节点先于成员。
export function moveCanvasNodeToFront(nodes: Node[], id: string): Node[] {
  const index = nodes.findIndex(node => node.id === id)
  if (index < 0) return nodes
  const target = nodes[index]
  if (target.type === 'groupNode') {
    const group = nodes.filter(node => node.id === id || node.parentId === id)
    return [...nodes.filter(node => node.id !== id && node.parentId !== id), ...group]
  }
  let end = nodes.length - 1
  while (end > index && nodes[end].parentId !== target.parentId) end--
  if (index === end) return nodes
  const next = nodes.slice()
  next.splice(index, 1)
  next.splice(end, 0, target)
  return next
}

// 保留仍在原组的卡片顺序。新增及换组节点沿用业务数组的父子先后，追加到已排序节点之后。
export function applyCanvasNodeOrder(nodes: Node[], order: readonly Entry[]): Node[] {
  if (!order.length) return nodes
  const remaining = new Map<string, Node>()
  for (const node of nodes) remaining.set(node.id, node)
  const ordered: Node[] = []
  for (const entry of order) {
    const node = remaining.get(entry.id)
    if (!node || node.parentId !== entry.parentId) continue
    ordered.push(node)
    remaining.delete(entry.id)
  }
  for (const node of remaining.values()) ordered.push(node)
  return ordered
}

// 忽略位置、选中和结果变化，只记录本次显示顺序需要的标识。
function stackEntries(nodes: Node[]): Entry[] {
  return nodes.map(({ id, parentId }) => ({ id, parentId }))
}

// 将点击和单节点起拖产生的顺序限制在本次画布内。清除选区、切换只读都不回退顺序。
export function useCanvasNodeStacking(nodes: Node[]) {
  const projectId = useUIStore(state => state.currentProject?.id)
  const flowId = useUIStore(state => state.currentFlow.id)
  const [order, setOrder] = useState<Entry[]>([])
  const orderedNodes = useMemo(() => applyCanvasNodeOrder(nodes, order), [nodes, order])

  useLayoutEffect(() => {
    // 移除已删除的 ID，撤销删除或重新加入的节点按新出现的顺序处理。
    if (order.length && (order.length !== orderedNodes.length || order.some((entry, index) =>
      entry.id !== orderedNodes[index].id || entry.parentId !== orderedNodes[index].parentId))) {
      setOrder(stackEntries(orderedNodes))
    }
  }, [orderedNodes, order])

  useLayoutEffect(() => {
    setOrder(previous => previous.length ? [] : previous)
  }, [projectId, flowId])

  // 只响应显式置顶动作，不从 selected 推断，避免框选途中短暂的单选改变顺序。
  const bringToFront = useCallback((id: string) => {
    const next = moveCanvasNodeToFront(orderedNodes, id)
    if (next !== orderedNodes) setOrder(stackEntries(next))
  }, [orderedNodes])

  return { orderedNodes, bringToFront }
}
