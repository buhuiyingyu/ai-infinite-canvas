// 区分上传、生成与任务重试错误，按是否已发送生成请求提供对应操作。
import { IconAlertCircle, IconRefresh } from '@tabler/icons-react'
import { Button } from '@/components/AppButton'
import { handleNodeWheelCapture } from '../../nodeWheel'
import type { TaskNodeSubmission } from '../useTaskNodeSubmission'

// 无任务且确定未发出请求时允许按当前输入重新发送，已受理的任务沿用独立重试接口。
export function GenerationErrorContent({ kind, error, height, isUpload = false, retry }: { kind: 'text' | 'image' | 'video' | 'audio'; error: unknown; height?: number; isUpload?: boolean; retry?: TaskNodeSubmission }) {
  const detail = error && typeof error === 'object' ? error as Record<string, unknown> : null
  const resend = detail?.phase === 'submit' && detail.beforeRequest === true && !retry?.hasJob
  const disabledReason = resend ? retry?.runDisabledReason : retry?.retryDisabledReason
  const message = typeof detail?.message === 'string' && detail.message.trim() ? detail.message
    : typeof error === 'string' && error.trim() ? error : '未返回失败原因'
  const kindLabel = { text: '文本', image: '图片', video: '视频', audio: '音频' }[kind]
  const title = isUpload ? `${kindLabel}上传失败`
    : detail?.phase === 'query' ? '任务查询失败' : detail?.phase === 'retry' ? '任务重试失败' : detail?.phase === 'submit' ? '生成提交失败' : `${kindLabel}生成失败`
  // 正文和留白保留起拖；按钮阻止事件冒泡，避免重试同时切换选区或触发画布拖动。
  return <div role="alert" style={{ height }} onWheelCapture={handleNodeWheelCapture} className={`${height === undefined ? 'flex-1 min-h-0' : 'shrink-0'} box-border min-w-0 w-full overflow-y-auto overscroll-contain p-4 select-none`} data-generation-error>
    <div className="flex min-h-full min-w-0 flex-col justify-center gap-2 text-center">
    <div className="flex flex-col items-center gap-2 text-sm font-medium text-destructive">
      <IconAlertCircle size={18} className="shrink-0" aria-hidden="true" />
      <span>{title}</span>
    </div>
    <p className="whitespace-pre-wrap text-sm text-foreground [overflow-wrap:anywhere]">{message}</p>
    {retry && !isUpload && kind !== 'audio' && <div className="flex flex-col items-center gap-2">
      {/* 透明轮廓为小数缩放时的重绘保留边缘余量；不强制合成整按钮，避免文字位图缩放发糊。 */}
      <Button type="button" size="sm" variant="default" className="nodrag nopan border-0 bg-violet-500 text-white hover:bg-violet-600 outline-1 outline-solid outline-transparent transition-none"
        loading={retry.isRunning} disabled={Boolean(disabledReason)}
        title={disabledReason} onPointerDown={event => event.stopPropagation()}
        onClick={event => { event.stopPropagation(); void (resend ? retry.handleRun() : retry.handleRetry()) }}>
        {!retry.isRunning && <IconRefresh aria-hidden="true" />}{resend ? '重新发送' : '重试'}
      </Button>
    </div>}
    </div>
  </div>
}
