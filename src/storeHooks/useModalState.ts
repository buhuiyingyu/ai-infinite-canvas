// 为通用弹窗宿主组合读取展示状态。
import { useShallow } from 'zustand/react/shallow'
import { useModalStore } from '@/stores/modalStore'

// 订阅弹窗展示所需字段，保持其他 store 更新时的渲染边界。
export const useModalState = () => useModalStore(useShallow((state) => ({
  opened: state.opened,
  title: state.title,
  children: state.children,
  confirm: state.confirm,
  labels: state.labels,
})))
