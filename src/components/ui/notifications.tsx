import React from 'react'
import { ToastHost, toastController, type Toast } from '@/components/toast'

function typeFromColor(color: unknown): Toast['type'] {
  if (color === 'red') return 'error'
  if (color === 'green' || color === 'teal') return 'success'
  if (color === 'yellow' || color === 'orange') return 'warning'
  return 'info'
}

function fromInput(input: any): Omit<Toast, 'id'> {
  return {
    title: input.title,
    message: input.message,
    type: typeFromColor(input.color),
    ttl: input.autoClose === false ? Infinity : typeof input.autoClose === 'number' ? input.autoClose : undefined,
    action: input.action,
    loading: input.loading,
    closeButton: input.withCloseButton,
  }
}

export const notifications = {
  show(input: any) {
    return toastController.show({ ...fromInput(input), id: input.id })
  },
  update(input: any) {
    return toastController.update(input.id, fromInput(input))
  },
  hide(id: string | number) { toastController.dismiss(id) },
  clean() { toastController.dismiss() },
}

export function Notifications({ zIndex, style, ...props }: React.ComponentProps<typeof ToastHost> & { zIndex?: number }) {
  return <ToastHost {...props} style={{ ...style, zIndex }} />
}
