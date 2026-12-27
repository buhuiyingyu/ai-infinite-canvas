// 跟踪主图资源的替换和释放，同时为组封面提供当前结果地址。
import { useEffect, useRef } from 'react'
import type { Node as FlowNode } from '@xyflow/react'
import { selectedCanvasResult } from './canvasContent'
import { useRFStore } from '@/stores/canvasStore'
import { resourceManager } from '@/lib/resources'

type RFStoreState = ReturnType<typeof useRFStore.getState>

type NodePrimaryImageBinding = {
  imageUrl: string | null
  nodeId: string
}

// 空地址不参与资源跟踪。
const normalizeImageUrl = (value: unknown): string | null => {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed ? trimmed : null
}

// 按用途读取所选图片，组封面使用缩略图，引用和原图资源缓存使用 HTTP 原图。
export const resolveNodePrimaryImageUrl = (node: FlowNode, field: 'thumbnailUrl' | 'httpUrl'): string | null => {
  if (node.type !== 'taskNode' || node.data.kind !== 'image') return null
  return normalizeImageUrl(selectedCanvasResult(node.data)?.[field])
}

// 只订阅节点与主图地址，拖动和选中不触发资源释放。
const selectNodePrimaryImageBindings = (state: RFStoreState): NodePrimaryImageBinding[] =>
  state.nodes.map((node) => ({
    nodeId: String(node.id),
    imageUrl: resolveNodePrimaryImageUrl(node as FlowNode, 'httpUrl'),
  }))

// 按节点身份和地址比较当前引用。
const areNodePrimaryImageBindingsEqual = (a: NodePrimaryImageBinding[], b: NodePrimaryImageBinding[]) => {
  if (a === b) return true
  if (a.length !== b.length) return false
  for (let index = 0; index < a.length; index += 1) {
    if (a[index]?.nodeId !== b[index]?.nodeId) return false
    if (a[index]?.imageUrl !== b[index]?.imageUrl) return false
  }
  return true
}

// 节点删除时释放关联资源，切换结果时释放旧的原图引用。
export function useCanvasImageResources() {
  const nodePrimaryImageBindings = useRFStore(selectNodePrimaryImageBindings, areNodePrimaryImageBindingsEqual)
  const previousNodeImageMapRef = useRef<Map<string, string | null>>(new Map())

  useEffect(() => {
    const previousMap = previousNodeImageMapRef.current
    const nextMap = new Map<string, string | null>()
    for (const binding of nodePrimaryImageBindings) {
      nextMap.set(binding.nodeId, binding.imageUrl)
    }
    for (const [nodeId, previousUrl] of previousMap.entries()) {
      if (!nextMap.has(nodeId)) {
        resourceManager.releaseNodeResources(nodeId)
        continue
      }
      const nextUrl = nextMap.get(nodeId) ?? null
      if (previousUrl && nextUrl && previousUrl !== nextUrl) {
        const previousResourceId = resourceManager.buildResourceId({
          url: previousUrl,
          kind: 'image',
          variantKey: 'original',
        })
        resourceManager.releaseImage(previousResourceId)
      }
    }
    previousNodeImageMapRef.current = nextMap
  }, [nodePrimaryImageBindings])
}
