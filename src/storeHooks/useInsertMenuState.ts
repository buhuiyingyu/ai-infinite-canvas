// 为画布插入菜单组合读取屏幕展示坐标、固定画布落点和插入来源。
import { useShallow } from 'zustand/react/shallow'
import { useInsertMenuStore } from '@/stores/insertMenuStore'

// 浅比较菜单与落点字段，避免其他状态更新生成新对象触发渲染。
export const useInsertMenuState = () => useInsertMenuStore(useShallow((state) => ({
  open: state.open,
  x: state.x,
  y: state.y,
  flowPosition: state.flowPosition,
  edgeId: state.edgeId,
  fromNodeId: state.fromNodeId,
  fromHandle: state.fromHandle,
})))
