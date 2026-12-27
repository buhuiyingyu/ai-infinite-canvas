// 仅向画布快捷键提供重做动作，保留 Store 内部的历史机制。
import { useShallow } from 'zustand/react/shallow'
import { useRFStore } from '@/stores/canvasStore'

// 提供引用稳定的重做操作，画布节点变化时不重渲染调用方。
export const useCanvasHistoryActions = () => useRFStore(useShallow((state) => ({
  redo: state.redo,
})))
