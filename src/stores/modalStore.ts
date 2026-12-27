// 保存通用弹窗的运行态，并提供不依赖 React 组件的打开与关闭操作。
import type React from 'react'
import { create } from 'zustand'

type ModalState = {
  opened: boolean
  title?: React.ReactNode
  children?: React.ReactNode
  confirm?: () => void | Promise<void>
  labels?: { confirm?: string; cancel?: string }
}

export const useModalStore = create<ModalState>(() => ({ opened: false }))

// 关闭当前弹窗，保留原有确认按钮标签的清理时序。
const closeAll = () => useModalStore.setState({ opened: false, title: undefined, children: undefined, confirm: undefined })

export const modals = {
  // 打开普通弹窗并保存其展示内容。
  open(input: any) { useModalStore.setState({ opened: true, title: input.title, children: input.children }) },
  // 打开确认弹窗并保存确认回调及按钮文案。
  openConfirmModal(input: any) { useModalStore.setState({ opened: true, title: input.title, children: input.children, confirm: input.onConfirm, labels: input.labels }) },
  closeAll,
}
