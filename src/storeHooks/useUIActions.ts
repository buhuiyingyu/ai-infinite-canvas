// 为画布工作区组合读取常用 UI 操作，避免订阅无关界面数据。
import { useShallow } from 'zustand/react/shallow'
import { useUIStore } from '@/stores/uiStore'

// 提供画布工作区协调面板及项目的操作。
export const useUIActions = () => useUIStore(useShallow((state) => ({
  closeSubflow: state.closeSubflow,
  setActivePanel: state.setActivePanel,
  setCurrentProject: state.setCurrentProject,
  setDirty: state.setDirty,
  setCurrentFlow: state.setCurrentFlow,
})))
