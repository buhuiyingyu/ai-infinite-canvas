// 按业务节点顺序派生多选状态、组选择范围和统一选框。
import { useCallback, useLayoutEffect, useMemo } from 'react'
import { useStore, useStoreApi, type Node as FlowNode } from '@xyflow/react'
import { getSelectedNodeIds, useRFStore } from '@/stores/canvasStore'
import { getSelectionLayout } from './utils/groupFrame'
import { getCanvasSelection, getMarqueeTarget } from './canvasSelection'

// 按节点次序比较选择，避免位置更新导致选区引用变化。
const areStringArraysEqual = (a: string[], b: string[]) => {
  if (a === b) return true
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false
  }
  return true
}

// 比较显式选区，移动节点时不重建组操作上下文。
function sameSelection(a: ReturnType<typeof getCanvasSelection>, b: ReturnType<typeof getCanvasSelection>) {
  return areStringArraysEqual(a.selectedNodeIds, b.selectedNodeIds) && areStringArraysEqual(a.selectedGroupIds, b.selectedGroupIds)
}

const HEAVY_SELECTION_DRAG_THRESHOLD = 6

// 派生选框、操作条槽位和渲染状态，框选松手时让单卡和单组沿用单击行为。
export function useCanvasSelection(nodes: FlowNode[], dragging: boolean, bringToFront: (id: string) => void) {
  const flowStore = useStoreApi()
  const { selectedNodeIds, selectedGroupIds, singleGroupId } = useRFStore(state => getCanvasSelection(state.nodes), sameSelection)
  const selectedNodeCount = selectedNodeIds.length
  // 框选提交和打组都可能留下原生多选遮罩。只在手势结束且已无多选时释放其命中区域。
  const hasOverlay = useStore(state => state.nodesSelectionActive && !state.userSelectionActive)
  useLayoutEffect(() => {
    if (hasOverlay && selectedNodeCount < 2) flowStore.setState({ nodesSelectionActive: false })
  }, [flowStore, hasOverlay, selectedNodeCount])

  // 只在松手时改变目标与层级，拖框经过卡片期间保持 React Flow 原生选择。
  const onSelectionEnd = useCallback(() => {
    const state = useRFStore.getState()
    const target = getMarqueeTarget(state.nodes)
    if (!target) return
    state.selectOnlyNode(target)
    bringToFront(target)
  }, [bringToFront])
  const heavySelectionActive = selectedNodeCount > 1 || selectedGroupIds.length > 0
  const heavySelectionDragging = dragging && selectedNodeCount >= HEAVY_SELECTION_DRAG_THRESHOLD
  // 多选包含组壳时，沿用复制和断线快捷键的成员范围。单独选组不显示流光。
  const groupedSelection = selectedNodeCount > 1 && selectedGroupIds.length ? nodes : null
  const edgeSelectionIds = useMemo(() => {
    if (groupedSelection) return getSelectedNodeIds(groupedSelection)
    return new Set(selectedGroupIds.length ? [] : selectedNodeIds)
  }, [groupedSelection, selectedGroupIds, selectedNodeIds])
  const canvasRenderContextValue = useMemo(
    () => ({
      heavySelectionActive,
      heavySelectionDragging,
      selectedNodeCount,
    }),
    [heavySelectionActive, heavySelectionDragging, selectedNodeCount],
  )
  const selectionFrame = useMemo(() => selectedNodeCount > 1 ? getSelectionLayout(nodes) : null, [nodes, selectedNodeCount])
  return {
    selectedGroupIds, singleGroupId, heavySelectionActive, heavySelectionDragging, edgeSelectionIds,
    canvasRenderContextValue, selectionFrame, onSelectionEnd,
  }
}
