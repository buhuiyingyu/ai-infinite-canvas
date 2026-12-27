// 在系统默认半透明遮罩上展示无面板媒体预览，保留关闭、下载、焦点管理和画布事件隔离。
import { cn } from 'cn'
import { IconX } from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { useUIStore } from '@/stores/uiStore'
import { PreviewMediaContent } from './PreviewMediaContent'
import { PreviewDownloadButton } from './PreviewDownloadButton'

// 媒体按视口完整展示，下载固定底部、白底圆形关闭固定右上；透明空白交给遮罩，关闭卸载播放器。
export default function PreviewModal({ className }: { className?: string }) {
  const preview = useUIStore(s => s.preview)
  const close = useUIStore(s => s.closePreview)
  return <Dialog open={Boolean(preview)} onOpenChange={open => { if (!open) close() }}>
    <DialogContent showCloseButton={false}
      className={cn('preview-modal pointer-events-none top-0 flex h-dvh w-[92vw] max-w-none translate-y-0 flex-col items-center justify-center gap-0 overflow-visible rounded-none border-0 bg-transparent p-0 text-foreground shadow-none ring-0 sm:max-w-none', className)}
      onKeyDown={event => event.stopPropagation()} onPointerDown={event => event.stopPropagation()} onWheel={event => event.stopPropagation()}>
      {preview && <>
        <DialogTitle className="sr-only">素材预览</DialogTitle>
        <DialogDescription className="sr-only">查看素材，支持下载。</DialogDescription>
        <DialogClose render={<Button variant="ghost" size="icon-sm" className="pointer-events-auto absolute top-6 right-0 rounded-full bg-white text-muted-foreground hover:bg-white hover:text-foreground" aria-label="关闭" />}>
          <IconX aria-hidden />
        </DialogClose>
        <PreviewMediaContent key={`media:${preview.kind}:${preview.url}`} preview={preview} />
        <footer className="pointer-events-auto absolute bottom-[max(16px,env(safe-area-inset-bottom))] flex justify-center">
          <PreviewDownloadButton key={`download:${preview.kind}:${preview.url}`} preview={preview} />
        </footer>
      </>}
    </DialogContent>
  </Dialog>
}
