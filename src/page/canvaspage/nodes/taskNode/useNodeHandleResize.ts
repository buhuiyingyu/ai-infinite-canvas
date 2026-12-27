// 按 React Flow 实例共用端口层与加号尺寸观察器，批量刷新节点高度及缩放补偿后的连线端点。
import { useEffect, type RefObject } from 'react'
import { useNodeId, useStoreApi, useUpdateNodeInternals } from '@xyflow/react'

type ObserverGroup = { observer: ResizeObserver; targets: Map<Element, string> }
// useStoreApi 的包装对象在不同 Hook 中不同；getState 是同一画布共享且稳定的身份。
const groups = new WeakMap<ReturnType<typeof useStoreApi>['getState'], ObserverGroup>()

// 监听端口层及左右加号的布局尺寸；节点类型切换时重绑，缩放复用批量测量，卸载时释放监听。
export function useNodeHandleResize(layerRef: RefObject<HTMLDivElement | null>, kind: string) {
  const nodeId = useNodeId()
  const { getState } = useStoreApi()
  const updateNodeInternals = useUpdateNodeInternals()
  useEffect(() => {
    const layer = layerRef.current
    if (!nodeId || !layer) return
    let group = groups.get(getState)
    if (!group) {
      const targets = new Map<Element, string>()
      const observer = new ResizeObserver(entries => {
        const ids = new Set<string>()
        for (const entry of entries) {
          const id = targets.get(entry.target)
          if (id !== undefined) ids.add(id)
        }
        // 公共 API 接收数组并自行安排一个动画帧；不逐节点调度，也不额外延迟一帧。
        if (ids.size) updateNodeInternals([...ids])
      })
      group = { observer, targets }
      groups.set(getState, group)
    }
    // 单独观察加号，才能捕获缩放补偿引起的尺寸变化；仅观察节点层会遗漏这类变化。
    const elements = [layer, ...layer.querySelectorAll<HTMLElement>('.tc-handle--plus')]
    for (const element of elements) {
      group.targets.set(element, nodeId)
      group.observer.observe(element)
    }
    return () => {
      for (const element of elements) {
        group.observer.unobserve(element)
        group.targets.delete(element)
      }
      if (!group.targets.size) {
        group.observer.disconnect()
        groups.delete(getState)
      }
    }
  }, [getState, kind, layerRef, nodeId, updateNodeInternals])
}
