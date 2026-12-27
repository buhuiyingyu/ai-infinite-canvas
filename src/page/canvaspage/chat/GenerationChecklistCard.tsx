// 生成确认卡协调本地选择、节点定位和画布最新结果；任务行与底部操作分别展示。
import { IconAlertCircle } from '@tabler/icons-react'
import { useCallback, useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { cn } from 'cn'
import type { MuseGenerationChecklist, MuseChecklistItem, MuseMediaPart } from '@/api/museChatProtocol'
import { useAiChatRuntimeStore } from '@/stores/chatRuntimeStore'
import { useRFStore } from '@/stores/canvasStore'
import { useChecklistTerminalJobs } from '@/storeHooks/useChecklistTerminalJobs'
import { useCanvasModelCatalogStore } from '@/stores/canvasModelCatalogStore'
import { useUIStore } from '@/stores/uiStore'
import { requestCanvasNodeFocus } from '../canvasNodeFocus'
import {
  checklistCanvasJobs, checklistNodeJobId, isChecklistActionable, isChecklistFullySent, isChecklistItemSending,
  checklistNodeAvailability, isChecklistNodeSelectable, selectedChecklistItems, selectChecklistSource,
} from './chatChecklistState'
import { useCanvasSubmissionState } from '../runner/canvasGeneration'
import { checklistHeading, checklistItemResult, checklistParameterSummary } from './generationChecklistPresentation'
import { GenerationChecklistItem } from './GenerationChecklistItem'
import { GenerationChecklistResultItem } from './GenerationChecklistResultItem'
import { GenerationChecklistFooter } from './GenerationChecklistFooter'

type Props = {
  card: MuseGenerationChecklist
  messageId: string
  dockTarget?: HTMLDivElement | null
  hasLaterUserMessage?: boolean
  loadingPaused?: boolean
  disabled?: boolean
  submitting?: boolean
  cancelling?: boolean
  actionState?: 'submitting' | 'accepted'
  pendingAction?: 'submit' | 'cancel'
  submittedSelection?: string[]
  onConfirm?: (selected: string[]) => void
  onCancel?: () => void
}

// 整卡受理、全部独立发送或用户继续发送时，从悬浮位置回到原消息。历史加载和切换清单不播放。
function useChecklistReturn(dockTarget: Props['dockTarget'], actionId: MuseGenerationChecklist['action_id'], returning: boolean) {
  const section = useRef<HTMLElement>(null)
  const origin = useRef<{ actionId: string; top: number } | null>(null)
  // 继续发送不会经过清单提交态，在 Portal 移除旧元素前量取位置，包含输入区高度变化。
  const bindSection = useCallback((node: HTMLElement | null) => {
    if (!node && dockTarget && actionId && section.current) {
      origin.current = { actionId, top: section.current.getBoundingClientRect().top }
    }
    section.current = node
  }, [dockTarget, actionId])
  useLayoutEffect(() => {
    const node = section.current
    const from = origin.current
    origin.current = null
    if (!node || !actionId || !node.animate || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    if (dockTarget || !returning || from?.actionId !== actionId) return
    // 父级在布局阶段撤掉占位。微任务在首帧绘制前量终点，不让清单先闪到终点再回跳。
    queueMicrotask(() => {
      if (section.current !== node) return
      const distance = from.top - node.getBoundingClientRect().top
      if (distance < 1) return
      node.animate([{ transform: `translateY(${distance}px)` }, { transform: 'none' }],
        { duration: 200, easing: 'cubic-bezier(0.25, 0.7, 0.3, 1)' })
    })
  }, [dockTarget, actionId, returning])
  return bindSection
}

// 保留清单的发送和勾选依据，另按当前画布节点同步结果、进度与标题。
export function GenerationChecklistCard({ card, messageId, dockTarget, hasLaterUserMessage = false, loadingPaused = false, disabled, submitting, cancelling, actionState, pendingAction, submittedSelection, onConfirm, onCancel }: Props) {
  const sessionId = useAiChatRuntimeStore(state => state.currentSessionId)
  const runtime = useAiChatRuntimeStore(state => state.runtimeBySessionId[sessionId])
  const nodes = useRFStore(state => state.nodes)
  const canvasJobs = checklistCanvasJobs(card, nodes)
  const fullySent = isChecklistFullySent(card, canvasJobs)
  const unconfirmed = !fullySent && hasLaterUserMessage && card.status === 'awaiting' && !actionState
  const section = useChecklistReturn(dockTarget, card.action_id, fullySent || unconfirmed || actionState === 'accepted')
  const models = useCanvasModelCatalogStore(state => state.response?.data.models)
  const dirty = useUIStore(state => state.isDirty)
  const waiting = !fullySent && !unconfirmed && isChecklistActionable(card)
  const submissions = useCanvasSubmissionState(state => waiting ? state : undefined)
  const sending = new Set(card.items.filter(item => submissions && !canvasJobs.has(item.task_item_id) && isChecklistItemSending(item, submissions))
    .map(item => item.task_item_id))
  const locked = Boolean(disabled || submitting || cancelling || actionState)
  // 保留用户的原始选择，发送被拒绝时可恢复该项，同时保留等待期间对其他项的修改。
  const selection = waiting ? submittedSelection ?? selectedChecklistItems(card, runtime ?? {}) : card.selected_item_ids
  const states = card.items.map(item => waiting && !canvasJobs.has(item.task_item_id) ? checklistNodeAvailability(item) : 'available')
  const deletedCount = states.filter(state => state === 'deleted').length
  const selected = selection.filter(id => !sending.has(id) && card.items.some((item, index) =>
    item.task_item_id === id && (states[index] === 'available' || states[index] === 'pending')))
  const media = (runtime?.messages ?? []).flatMap(message => message.parts ?? []).filter((part): part is MuseMediaPart => part.type === 'media')
  const itemNodes = card.items.map(item => nodes.find(node => node.id === item.node_id))
  // 最新任务仅用于订阅展示，不能改变独立发送日志、剩余勾选或待确认卡的归位时机。
  const nodeJobs = itemNodes.map(node => node && checklistNodeJobId(node))
  const terminalJobs = useChecklistTerminalJobs(card, media, canvasJobs, nodeJobs)
  const results = card.items.map((item, index) => checklistItemResult(card, item, media, itemNodes[index], terminalJobs, canvasJobs.get(item.task_item_id)))
  // 已取消或只读的历史卡也按实际画布执行状态切换结果布局。
  const showResults = card.status === 'confirmed' || (!waiting && !(unconfirmed && canvasJobs.size) && results.some(result => result.status !== undefined))
  const heading = checklistHeading(card, waiting, results, unconfirmed && !showResults, canvasJobs)
  const hasFailed = results.some(result => result.status === 'failed')
  // 独立发送的任务也参与结果标题，历史、取消和失败标题保持静态。
  const titleRunning = showResults && !loadingPaused && !card.read_only && card.status !== 'cancelled' && !hasFailed
    && results.some(result => result.status === 'submitted' || result.status === 'in_progress' || result.status === 'unknown')

  // 历史卡只定位原节点，不将旧清单重新设为文本修订来源。
  const focus = (item: MuseChecklistItem) => {
    if (!item.node_id || !nodes.some(node => node.id === item.node_id)) return
    if (waiting) selectChecklistSource(sessionId, messageId, card)
    useRFStore.getState().onNodesChange(nodes.map(node => ({ type: 'select', id: node.id, selected: node.id === item.node_id })))
    requestCanvasNodeFocus([item.node_id], { showAll: false })
  }

  // 勾选仅更新当前版本授权，缺失节点暂不创建；已执行项和锁定状态不接受额外操作。
  const toggle = (item: MuseChecklistItem, checked: boolean) => {
    if (locked || isChecklistItemSending(item) || !isChecklistNodeSelectable(item, card)) return
    selectChecklistSource(sessionId, messageId, card, checked ? [...selection, item.task_item_id] : selection.filter(id => id !== item.task_item_id))
  }

  const content = <section ref={section} className={'my-3 overflow-hidden rounded-2xl border border-[#e1e4ef] bg-[#f7f7fa] font-sans' + (loadingPaused ? ' [&_.animate-spin]:[animation-play-state:paused]' : '')} aria-label="生成任务清单" aria-busy={submitting || cancelling || undefined}>
    <header className="flex flex-wrap items-center gap-x-1.5 gap-y-1 px-3.5 pt-3 pb-1.5">
      {showResults && hasFailed ? <IconAlertCircle aria-hidden size={16} className="shrink-0 text-violet-500" /> : null}
      <strong className={cn('text-[13px] leading-5 font-semibold text-[#252932]', titleRunning && 'tc-chat-activity-running')}>{heading.title}</strong>
      <span className="ml-auto text-xs leading-5 text-[#758095]">{heading.summary}</span>
    </header>
    <ul aria-label="生成任务列表" className="divide-y divide-[#e3e5ed] px-2 py-1">
      {card.items.map((item, index) => {
        const node = itemNodes[index]
        const model = models?.find(model => model.id === item.model?.id)
        const parameters = checklistParameterSummary(item, model)
        if (showResults || canvasJobs.has(item.task_item_id)) return <GenerationChecklistResultItem key={item.task_item_id} item={item} result={results[index]}
          parameters={parameters} available={Boolean(node)} focused={Boolean(node?.selected)} onFocus={() => focus(item)} />
        return <GenerationChecklistItem key={item.task_item_id} item={item} index={index} waiting={waiting} checked={selected.includes(item.task_item_id)}
          locked={locked || sending.has(item.task_item_id)} available={Boolean(node) && states[index] === 'available'}
          availability={states[index]} selectable={isChecklistNodeSelectable(item, card)} focused={Boolean(node?.selected)}
          modelIcon={model?.icon} parameters={parameters} result={results[index]}
          onToggle={checked => toggle(item, checked)} onFocus={() => focus(item)} />
      })}
    </ul>
    {waiting ? <GenerationChecklistFooter selectedCount={selected.length} total={card.items.length - canvasJobs.size - deletedCount}
      deletedCount={deletedCount} dirty={dirty} locked={locked || sending.size > 0}
      submitting={submitting} cancelling={cancelling} accepted={actionState === 'accepted'} pendingAction={pendingAction}
      onCancel={onCancel} onConfirm={onConfirm ? () => onConfirm(selected) : undefined} /> : null}
  </section>
  return dockTarget ? createPortal(content, dockTarget) : content
}
