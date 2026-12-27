// 共用添加面板与空画布快捷入口的配置选项、节点创建及错误提示。
import { useCallback } from 'react'
import { useUIStore } from '@/stores/uiStore'
import { useRFStore } from '@/stores/canvasStore'
import { useCanvasModelCatalogStore } from '@/stores/canvasModelCatalogStore'
import { toast } from '@/components/toast'
import { getTaskNodeSchema } from '../nodes/taskNodeSchema'
import { listVisibleCanvasNodeTypes } from '../canvasConfigRuntime'

// 按接口顺序提供可创建类型；选择后在视口中央创建，成功关闭面板，失败保留入口并提示。
export function useNodeCreation() {
  const addNode = useRFStore(s => s.addNode)
  const setActivePanel = useUIStore(s => s.setActivePanel)
  const config = useCanvasModelCatalogStore(s => s.config)
  const status = useCanvasModelCatalogStore(s => s.status)
  const error = useCanvasModelCatalogStore(s => s.error)
  const options = config ? listVisibleCanvasNodeTypes(config).map(item => ({
    schema: getTaskNodeSchema(item.id), targetHandleId: null, label: item.name, description: item.description, icon: item.icon,
  })) : []

  // 只读状态在执行时再次核对，创建数据继续由原 Store 从接口模板构造。
  const addTaskNode = useCallback((kind: string) => {
    if (useUIStore.getState().viewOnly) return
    try {
      addNode('taskNode', undefined, { kind, centerInViewport: true })
      setActivePanel(null)
    } catch (error) {
      toast(error instanceof Error ? error.message : '创建节点失败', 'warning')
    }
  }, [addNode, setActivePanel])

  return { options, addTaskNode, emptyMessage: status === 'loading' ? '画布配置加载中' : status === 'error' ? error ?? '画布配置加载失败' : undefined }
}
