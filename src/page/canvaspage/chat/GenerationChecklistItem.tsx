// 生成清单候选行：展示模型、模式、参数和行内提示词，分别处理勾选与画布定位，也用于未执行的只读清单。
import { useId } from 'react'
import { IconAdjustmentsHorizontal, IconAlertCircle, IconCheck, IconCircleCheck, IconClock, IconLoader2, IconPhoto, IconVideo, IconVolume, IconZoomIn } from '@tabler/icons-react'
import { Button } from '@/components/AppButton'
import { cn } from 'cn'
import type { MuseChecklistItem } from '@/api/museChatProtocol'
import type { ChecklistItemResult, checklistParameterSummary } from './generationChecklistPresentation'
import type { checklistNodeAvailability } from './chatChecklistState'
import { ChecklistMissingNodeIcon } from './ChecklistMissingNodeIcon'
import { ModelIcon } from './ModelIcon'

type Props = {
  item: MuseChecklistItem
  index: number
  waiting: boolean
  checked: boolean
  locked: boolean
  available: boolean
  availability?: ReturnType<typeof checklistNodeAvailability>
  selectable: boolean
  focused: boolean
  modelIcon?: string
  parameters: ReturnType<typeof checklistParameterSummary>
  result: ChecklistItemResult
  onToggle: (checked: boolean) => void
  onFocus: () => void
}

// 在模型名后展示本项可见模式，区分已删除与未能核实的保存状态，避免把未入库的新卡误报为已删除。
export function GenerationChecklistItem({ item, index, waiting, checked, locked, available, availability, selectable, focused,
  modelIcon, parameters, result, onToggle, onFocus }: Props) {
  const promptId = useId()
  const TypeIcon = !available ? ChecklistMissingNodeIcon : item.node_type === 'image' ? IconPhoto : IconVideo
  const StatusIcon = result.status === 'failed' ? IconAlertCircle : result.status === 'succeeded' ? IconCircleCheck
    : result.status === 'in_progress' ? IconLoader2 : IconClock
  const unavailable = availability === 'deleted' ? '已删除'
    : availability === 'deleting' ? '删除待保存'
    : availability === 'unknown' ? '无法确认节点保存状态，请核对画布和访问权限'
    : available && waiting && !selectable && !locked ? '原节点已有生成任务，已取消勾选' : ''
  return <li data-task-id={item.task_item_id} data-active={focused}
    className="rounded-lg px-1.5 py-2 transition-colors hover:bg-[#f0edfa] focus-within:bg-[#f0edfa] data-[active=true]:bg-[#f0edfa]">
    <div className="flex items-start gap-2">
      {waiting ? <label className="relative mt-0.5 flex size-4 shrink-0 items-center justify-center">
        <input type="checkbox" aria-label={`选择${item.name}`} checked={checked} disabled={locked || !selectable}
          onChange={event => onToggle(event.target.checked)}
          className="peer size-4 cursor-pointer appearance-none rounded-[5px] border border-[#bfc5d3] bg-white checked:border-[#8b5cf6] checked:bg-[#8b5cf6] focus-visible:ring-2 focus-visible:ring-violet-300 focus-visible:ring-offset-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50" />
        <IconCheck aria-hidden size={12} stroke={3} className="pointer-events-none absolute text-white opacity-0 peer-checked:opacity-100 peer-checked:peer-disabled:opacity-50" />
      </label> : null}
      <div className="min-w-0 flex-1">
        <button type="button" aria-label={`定位任务：${item.name}`} aria-describedby={promptId} aria-disabled={!available}
          onClick={() => { if (available) onFocus() }} className="block w-full min-w-0 cursor-pointer rounded text-left outline-none focus-visible:ring-2 focus-visible:ring-violet-300 aria-disabled:cursor-default">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs leading-5 text-[#596174]">
            <span className="inline-flex min-w-0 items-center gap-1.5"><TypeIcon aria-hidden size={14} className="shrink-0" />
              <strong className="min-w-0 text-[13px] font-semibold text-[#252932] wrap-anywhere">{index + 1}. {item.name}</strong></span>
            {item.model?.name ? <span className="inline-flex min-w-0 items-center gap-1">
              {/* 目录图片不继承文字色，裁出按透明轮廓绘制的 currentColor 阴影；缺图方块也沿用同一处理。 */}
              <span className="block size-3.5 shrink-0 overflow-hidden">
                <ModelIcon key={modelIcon} src={modelIcon} className="block size-3.5 -translate-x-3.5 [filter:drop-shadow(14px_0_0_currentColor)]" />
              </span>
              <span className="wrap-anywhere">{item.model.name}{parameters.modeName ? ` · ${parameters.modeName}` : null}</span>
            </span> : null}
            {parameters.text ? <span className="inline-flex min-w-0 items-center gap-1"><IconAdjustmentsHorizontal aria-hidden size={14} className="shrink-0" /><span className="wrap-anywhere">{parameters.text}</span></span> : null}
            {parameters.audio ? <IconVolume size={14} aria-label="生成音频" /> : null}
          </span>
          <span id={promptId} className="mt-0.5 block truncate text-xs leading-5 text-[#758095]">{item.prompt}</span>
        </button>
        {result.text ? <p className={cn('mt-0.5 flex items-start gap-1 text-xs leading-5', result.status === 'failed' ? 'text-orange-600' : result.status === 'succeeded' ? 'text-emerald-600' : 'text-[#758095]')}>
          <StatusIcon aria-hidden size={13} className={cn('mt-0.5 shrink-0', result.status === 'in_progress' && 'animate-spin motion-reduce:animate-none')} />
          <span className="wrap-anywhere">{result.text}</span>
        </p> : null}
        {unavailable ? <p className="text-xs leading-5 text-[#8d96a8]">{unavailable}</p> : null}
      </div>
      <Button variant="ghost" size="icon-sm" aria-label={`定位：${item.name}`}
        disabled={!available} onClick={onFocus} className={cn('size-6 shrink-0 hover:bg-violet-100 hover:text-[#7c3aed]', focused ? 'text-[#7c3aed]' : 'text-[#758095]')}><IconZoomIn aria-hidden size={15} /></Button>
    </div>
  </li>
}
