// 生成清单结果行：展示模型、模式、参数、当前任务状态与 Job 查询进度，保留节点定位入口。
import { useId } from 'react'
import { IconAlertCircle, IconAlertTriangle, IconCircleCheck, IconClock, IconFocus2, IconLoader2, IconPhoto, IconPhotoX, IconVideo, IconVolume } from '@tabler/icons-react'
import { Button } from '@/components/AppButton'
import { cn } from 'cn'
import type { MuseChecklistItem } from '@/api/museChatProtocol'
import { useCanvasJobStore } from '@/stores/canvasJobStore'
import { useUIStore } from '@/stores/uiStore'
import { canvasJobRecordKey } from '../runner/canvasJobs'
import type { ChecklistItemResult, checklistParameterSummary } from './generationChecklistPresentation'
import { ChecklistMissingNodeIcon } from './ChecklistMissingNodeIcon'

type Props = {
  item: MuseChecklistItem
  result: ChecklistItemResult
  parameters: ReturnType<typeof checklistParameterSummary>
  available: boolean
  focused: boolean
  onFocus: () => void
}

// 只展示本行当前任务的进度。固定节点或媒体类型不匹配时，不能用别项的进度覆盖当前文案。
function GenerationChecklistResultStatus({ item, result, available }: Pick<Props, 'item' | 'result' | 'available'>) {
  const key = useUIStore(state => {
    const canvasProjectId = state.currentProject?.id, canvasFlowId = state.currentFlow.id
    if (!available || !canvasProjectId || !canvasFlowId || !result.jobId || (result.status !== 'submitted' && result.status !== 'in_progress')) return
    return canvasJobRecordKey({ canvasProjectId, canvasFlowId }, result.jobId)
  })
  const progress = useCanvasJobStore(state => {
    const job = key ? state.records[key] : undefined
    if ((job?.nodeId && job.nodeId !== item.node_id) || (job?.kind && job.kind !== item.node_type)) return
    return job?.progress
  })
  // 0% 是有效进度，首轮查询返回前沿用原状态文案。
  if (progress !== undefined) return <span className="flex min-w-0 items-center gap-2">
    <span className="shrink-0">生成中</span>
    <span role="progressbar" aria-label={`${item.name}生成进度`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}
      className="h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-violet-100">
      <span className="block h-full rounded-full bg-violet-500 transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${progress}%` }} />
    </span>
    <span className="min-w-9 shrink-0 text-right text-violet-700 tabular-nums">{progress}%</span>
  </span>
  const text = available ? result.text : '画布中未找到该节点'
  if (!text) return null
  const StatusIcon = !available ? IconAlertTriangle : result.status === 'failed' ? IconAlertCircle : result.status === 'succeeded' ? IconCircleCheck
    : result.status === 'in_progress' ? IconLoader2 : IconClock
  return <span className={cn('flex items-start gap-1', !available ? 'text-yellow-600' : result.status === 'failed' ? 'text-red-600' : result.status === 'succeeded' ? 'text-emerald-600' : 'text-[#758095]')}>
    <StatusIcon aria-hidden size={13} className={cn('mt-0.5 shrink-0', available && result.status === 'in_progress' && 'animate-spin motion-reduce:animate-none')} />
    <span className="wrap-anywhere">{text}</span>
  </span>
}

// 按模型、模式、参数的顺序拼接非空内容，将本项身份交给状态行核对进度。
export function GenerationChecklistResultItem({ item, result, parameters, available, focused, onFocus }: Props) {
  const descriptionId = useId()
  const failed = result.status === 'failed'
  const PlaceholderIcon = !available ? ChecklistMissingNodeIcon : failed ? IconPhotoX : item.node_type === 'image' ? IconPhoto : IconVideo
  const placeholderLabel = !available ? '画布节点缺失' : failed ? '媒体失败' : item.node_type === 'image' ? '图片占位' : '视频占位'
  const metadata = [item.model?.name, parameters.modeName, parameters.text].filter(Boolean).join(' · ')
  return <li data-task-id={item.task_item_id} data-active={focused}
    className="group/checklist-result flex items-center gap-2 rounded-lg px-1.5 py-2 transition-colors hover:bg-[#f0edfa] focus-within:bg-[#f0edfa] data-[active=true]:bg-[#f0edfa]">
    <button type="button" aria-label={`定位任务：${item.name}`} aria-describedby={descriptionId} aria-disabled={!available}
      onClick={() => { if (available) onFocus() }}
      className="flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-violet-300 aria-disabled:cursor-default">
      <PlaceholderIcon size={16} stroke={1.6} role="img" aria-label={placeholderLabel}
        className="mt-0.5 shrink-0 self-start text-[#8190ab] transition-colors group-hover/checklist-result:text-[#7c3aed] group-data-[active=true]/checklist-result:text-[#7c3aed]" />
      <span className="min-w-0 flex-1">
        <strong className="block text-[13px] leading-5 font-semibold text-[#252932] wrap-anywhere">{item.name}</strong>
        <span id={descriptionId} className="block text-xs leading-[18px] text-[#758095]">
          {metadata || parameters.audio ? <span className="flex flex-wrap items-center gap-1"><span className="wrap-anywhere">{metadata}</span>
            {parameters.audio ? <IconVolume size={13} aria-label="生成音频" /> : null}</span> : null}
          <GenerationChecklistResultStatus item={item} result={result} available={available} />
        </span>
      </span>
    </button>
    <Button variant="ghost" size="icon-sm" aria-label={`定位：${item.name}`} disabled={!available} onClick={onFocus}
      className={cn('size-6 shrink-0 hover:bg-violet-100 hover:text-[#7c3aed]', focused ? 'text-[#7c3aed]' : 'text-[#758095]')}><IconFocus2 aria-hidden size={16} /></Button>
  </li>
}
