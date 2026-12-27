// 共用提交、排队、生成与媒体预览加载提示，生成进度只读取画布 Job 查询结果。
import { IconLoader2 } from '@tabler/icons-react'
import { useNodeId } from '@xyflow/react'
import { useCanvasJobStore } from '@/stores/canvasJobStore'
import { useUIStore } from '@/stores/uiStore'
import { currentCanvasJobId } from '../../../runner/canvasJobRetry'
import { canvasJobRecordKey } from '../../../runner/canvasJobs'

// 只订阅本节点当前绑定的 Job，重试换绑后不再显示旧任务的进度。
function NodeGenerationProgress() {
  const nodeId = useNodeId()
  const jobId = nodeId && currentCanvasJobId(nodeId)
  const key = useUIStore(state => {
    const canvasProjectId = state.currentProject?.id, canvasFlowId = state.currentFlow.id
    if (jobId && canvasProjectId && canvasFlowId) return canvasJobRecordKey({ canvasProjectId, canvasFlowId }, jobId)
  })
  const progress = useCanvasJobStore(state => key ? state.records[key]?.progress : undefined)
  // 首次查询前不补进度，服务端返回的 0% 仍需展示。
  if (progress === undefined) return null
  return <div className="absolute inset-x-4 bottom-3 flex items-center gap-2 text-xs font-medium text-violet-700 tabular-nums">
    <div role="progressbar" aria-label="节点生成进度" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}
      className="h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-violet-100">
      <div className="h-full rounded-full bg-[var(--handle-color-video)] transition-[width] duration-300 motion-reduce:transition-none"
        style={{ width: `${progress}%` }} />
    </div>
    <span className="min-w-9 shrink-0 text-right">{progress}%</span>
  </div>
}

// 提交、排队和预览加载只显示居中提示；生成时在底部独立定位进度，不改变卡片尺寸和提示位置。
export function GenerationOverlay({ visible, status, label }: { visible: boolean; status?: string; label?: string }) {
  if (!visible) return null
  return <div role="status" className="tc-task-node__gen-overlay absolute inset-0 z-40 flex flex-col items-center justify-center gap-2 rounded-[inherit] bg-inherit p-2 text-center pointer-events-none">
    <IconLoader2 size={32} className="animate-spin text-[color:var(--handle-color-video)]" aria-hidden="true" />
    <span>{label ?? (status === 'submitting' ? '提交中' : status === 'queued' ? '排队中' : '生成中')}</span>
    {status === 'running' && !label ? <NodeGenerationProgress /> : null}
  </div>
}
export default GenerationOverlay
