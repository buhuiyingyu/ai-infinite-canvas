// 按节点类型读取同一份画布模型目录，组件不直接发起接口请求。
import React from 'react'
import type { CanvasModelNodeType } from '@/api/canvasModels'
import { useCanvasModelCatalogStore } from '@/stores/canvasModelCatalogStore'

// 从完整目录筛选当前界面所需的模型，并提供共享加载状态。
export function useCanvasModels(nodeType: CanvasModelNodeType | null) {
  const response = useCanvasModelCatalogStore((state) => state.response)
  const status = useCanvasModelCatalogStore((state) => state.status)
  const error = useCanvasModelCatalogStore((state) => state.error)
  const models = React.useMemo(() => nodeType
    ? response?.data.models.filter((model) => model.node_type === nodeType) ?? []
    : [], [nodeType, response])
  return { models, loading: nodeType !== null && (status === 'idle' || status === 'loading'), error: nodeType ? error : null }
}
