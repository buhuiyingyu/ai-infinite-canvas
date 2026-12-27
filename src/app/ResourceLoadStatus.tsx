// 在路由外展示不可关闭的资源失败弹窗，并记录业务路由首次挂载成功。
import { useEffect, useSyncExternalStore } from 'react'
import {
  AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle, AlertDialogAction,
} from '@/components/ui/alert-dialog'
import { resourceLoadRecovery } from './resourceLoadRecovery'

// 弹窗独立于路由和页面错误边界；唯一按钮保留键盘焦点，但不显示亮色焦点边框。
export function ResourceLoadRecoveryDialog() {
  const open = useSyncExternalStore(resourceLoadRecovery.subscribe, resourceLoadRecovery.getSnapshot)
  return <AlertDialog open={open} onOpenChange={(_, details) => details.cancel()}>
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>页面资源加载失败</AlertDialogTitle>
        <AlertDialogDescription>页面资源加载失败，请刷新页面后重试。</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogAction className="focus-visible:ring-0! focus-visible:border-transparent!" onClick={resourceLoadRecovery.reload}>刷新页面</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
}

// 放在 Suspense 内容内，只有对应业务模块实际挂载后才结束首次加载阶段。
export function ResourceLoadReady({ enabled = true }: { enabled?: boolean }) {
  useEffect(() => {
    if (enabled) resourceLoadRecovery.markReady()
  }, [enabled])
  return null
}
