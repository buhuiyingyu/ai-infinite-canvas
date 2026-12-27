import React from 'react'
import { createPortal } from 'react-dom'
import { Toaster, toast as sonnerToast, type ExternalToast } from 'sonner'

type ToastType = 'info' | 'success' | 'error' | 'warning'

export type Toast = {
  id?: string | number
  title?: React.ReactNode
  message: React.ReactNode
  type?: ToastType
  ttl?: number
  action?: React.ReactNode
  loading?: boolean
  closeButton?: boolean
}

function showToast(input: Toast): string | number {
  const title = input.title ?? input.message
  const options: ExternalToast = {
    id: input.id,
    description: input.title ? input.message : undefined,
    duration: input.ttl,
    action: input.action,
    closeButton: input.closeButton,
  }
  if (input.loading) return sonnerToast.loading(title, options)
  if (input.type === 'success') return sonnerToast.success(title, options)
  if (input.type === 'error') return sonnerToast.error(title, options)
  if (input.type === 'warning') return sonnerToast.warning(title, options)
  return sonnerToast.info(title, options)
}

export function toast(message: React.ReactNode, type: ToastType = 'info') {
  return showToast({ message, type })
}

export const toastController = {
  show: showToast,
  update(id: string | number, input: Omit<Toast, 'id'>) {
    return showToast({ ...input, id })
  },
  dismiss(id?: string | number) {
    sonnerToast.dismiss(id)
  },
}

// 将通知挂到 body，避免被应用根节点的隔离层压在弹窗下；统一全局字体，默认顶部居中且位于全局 80 层。
export function ToastHost(props: React.ComponentProps<typeof Toaster>) {
  if (typeof document === 'undefined') return null
  // Sonner 默认自带系统字体，需显式接入全局字体；调用方仍可通过 style 覆盖。
  return createPortal(
    <Toaster
      richColors
      closeButton
      position="top-center"
      offset={{ top: 64, right: 16 }}
      mobileOffset={{ top: 64, right: 16, left: 16 }}
      toastOptions={{
        classNames: {
          toast: 'border-border bg-popover text-popover-foreground shadow-lg',
          description: 'text-muted-foreground',
        },
      }}
      {...props}
      style={{ fontFamily: 'var(--font-sans)', ...props.style, zIndex: props.style?.zIndex ?? 80 }}
    />,
    document.body,
  )
}
