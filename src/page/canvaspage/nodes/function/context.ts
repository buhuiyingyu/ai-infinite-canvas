import { useUIStore } from '@/stores/uiStore'
import { useRFStore } from '@/stores/canvasStore'
import { resolveNodeMedia } from './media'
import type { NodeActionContext } from './types'

// 点击时读取当前主结果，历史预览保留调用方明确指定的媒体。
export function createNodeActionContext(nodeId: string, options: Partial<NodeActionContext> = {}): NodeActionContext {
  return {
    nodeId,
    viewOnly: useUIStore.getState().viewOnly,
    ...options,
    getMedia: () => {
      const data = useRFStore.getState().nodes.find(node => node.id === nodeId)?.data
      return data ? resolveNodeMedia(data, options.getMedia?.()) : null
    },
  }
}
