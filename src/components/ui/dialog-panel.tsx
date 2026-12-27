import * as React from 'react'
import { cn } from 'cn'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './dialog'

type DialogPanelProps = Omit<React.ComponentProps<typeof DialogContent>, 'title'> & { open: boolean; onOpenChange: (open: boolean) => void; title?: React.ReactNode; description?: React.ReactNode; dismissible?: boolean; modal?: boolean; bodyClassName?: string; bodyStyle?: React.CSSProperties; headerClassName?: string; headerStyle?: React.CSSProperties }
export function DialogPanel({ open, onOpenChange, title, description, dismissible = true, modal = true, bodyClassName, bodyStyle, headerClassName, headerStyle, children, className, ...props }: DialogPanelProps) {
  return <Dialog open={open} modal={modal} onOpenChange={(next, details) => { if (next || dismissible || details.reason === 'trigger-press') onOpenChange(next); else details.cancel() }}><DialogContent className={cn('max-h-[calc(100dvh-2rem)] overflow-y-auto', className)} {...props}>{title && <DialogHeader className={headerClassName} style={headerStyle}><DialogTitle>{title}</DialogTitle>{description && <DialogDescription>{description}</DialogDescription>}</DialogHeader>}<div className={bodyClassName} style={bodyStyle}>{children}</div></DialogContent></Dialog>
}
