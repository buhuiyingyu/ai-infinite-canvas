// 在会话末尾显示唯一的离线、续接或同步提示，按钮只请求恢复当前会话。
import { IconLoader2, IconWifiOff, IconAlertCircle } from '@tabler/icons-react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import type { ChatConnectionPhase } from '@/stores/chatRuntimeStore'

export type ChatConnectionNoticeProps = { phase: ChatConnectionPhase; onRetry: () => void }

const labels: Record<ChatConnectionPhase, string> = {
  offline: '网络连接已断开，恢复后将自动重连',
  reconnecting: '正在重新连接…',
  syncing: '正在同步会话内容…',
  failed: '连接恢复失败，请稍后重试',
  uncertain: '会话已同步，可再次查询记录',
}

// 重连和查询共享同一位置；进行中撤下操作入口，保留状态朗读。
export function ChatConnectionNotice({ phase, onRetry }: ChatConnectionNoticeProps) {
  const busy = phase === 'reconnecting' || phase === 'syncing'
  const Icon = busy ? IconLoader2 : phase === 'offline' ? IconWifiOff : IconAlertCircle
  return <Alert role="status" aria-live="polite" aria-atomic="true" data-slot="chat-connection-notice"
    className={`min-w-0 items-center gap-y-0 rounded-[10px] px-3 py-2.5 shadow-none [&>svg]:row-span-1 ${busy
      ? 'border-transparent bg-muted text-muted-foreground'
      : 'border-amber-200 bg-amber-50 text-foreground [&>svg]:text-amber-700'}`}>
    <Icon aria-hidden="true" className={busy ? 'size-4 animate-spin motion-reduce:animate-none' : 'size-4'} />
    <AlertDescription className="flex min-w-0 flex-wrap items-center justify-between gap-2 text-sm text-inherit">
      <span>{labels[phase]}</span>
      {(phase === 'failed' || phase === 'uncertain') && (
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
          {phase === 'uncertain' ? '重新查询' : '重新连接'}
        </Button>
      )}
    </AlertDescription>
  </Alert>
}
