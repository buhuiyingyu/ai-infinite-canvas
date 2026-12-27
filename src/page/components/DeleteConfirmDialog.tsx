// 共用删除确认弹窗，目标、删除请求及成功后的列表更新由各业务入口管理。
import type { ReactNode } from 'react'
import { Button } from '@/components/AppButton'
import {
  AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'

type Props = {
  open: boolean
  busy: boolean
  title: string
  children: ReactNode
  compact?: boolean
  autoFocusCancel?: boolean
  onClose: () => void
  onConfirm: () => Promise<void>
}

const compactStyles = {
  content: 'gap-5 rounded-[10px] p-[22px] shadow-xl ring-0 data-[size=default]:max-w-[min(400px,calc(100%-2rem))] data-[size=default]:sm:max-w-[400px]',
  header: 'place-items-start gap-2 text-left',
  title: 'font-semibold leading-6',
  description: 'text-[13px] leading-[21px] break-words [overflow-wrap:anywhere]',
  footer: 'mx-0 mb-0 flex-row justify-end gap-2.5 rounded-none border-0 bg-transparent p-0',
  cancel: 'h-9 min-w-14 rounded-md text-xs font-semibold',
  confirm: 'h-9 min-w-14 rounded-md bg-destructive text-xs font-semibold text-white hover:bg-destructive/90 dark:bg-destructive dark:hover:bg-destructive/90',
}

// 保留两种布局和各入口的聚焦设置。请求期间禁止取消和按 Escape 关闭，失败后的开关状态由调用方决定。
export default function DeleteConfirmDialog({ open, busy, title, children, compact, autoFocusCancel, onClose, onConfirm }: Props) {
  const styles = compact ? compactStyles : undefined
  return <AlertDialog open={open} onOpenChange={next => { if (!next && !busy) onClose() }}>
    <AlertDialogContent className={styles?.content}>
      <AlertDialogHeader className={styles?.header}>
        <AlertDialogTitle className={styles?.title}>{title}</AlertDialogTitle>
        <AlertDialogDescription className={styles?.description}>{children}</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter className={styles?.footer}>
        <Button variant={compact ? 'secondary' : 'outline'} className={styles?.cancel}
          autoFocus={autoFocusCancel} disabled={busy} onClick={onClose}>取消</Button>
        <Button variant="destructive" className={styles?.confirm}
          loading={busy} onClick={() => void onConfirm()}>删除</Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
}
