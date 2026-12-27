import React from 'react'
import { Badge } from '@/components/ui/badge'
import { NODE_HEADER_H } from '@/page/canvaspage/nodeSizes'
import { EditableNodeName } from '../../EditableNodeName'
import { useRFStore } from '@/stores/canvasStore'
import { CANVAS_UPLOAD_MEDIA_SIZE, CANVAS_UPLOAD_DURATION_SECONDS } from '../../../import/canvasUploadPlaceholder'
import type { CanvasResult } from '../../../canvasContent'
import type { getNodeRenderMetrics } from '../../../nodeSizes'
import type { Data } from '../../function/actionHelpers'
import { handleTaskNameKeyDown, useTaskNameEditor } from '../../function/rename'
import type { TaskNodeKind } from '../../taskNodeSchema'

type TaskNodeHeaderProps = {
  kind: TaskNodeKind
  currentLabel: string
  dimensionLabel?: string
  durationSeconds?: number | null
  isNew?: boolean
  viewOnly: boolean
  editing: boolean
  labelDraft: string
  onLabelDraftChange: React.ChangeEventHandler<HTMLInputElement>
  onCommitLabel: () => void
  onCancelEdit: () => void
  onStartEdit: () => void
  labelInputRef: React.Ref<HTMLInputElement>
}

// 渲染节点名称与媒体信息；尺寸在前、一位小数的秒时长在后，以间隔点分隔，编辑时隐藏。
export function TaskNodeHeader({ kind, currentLabel, dimensionLabel, durationSeconds, isNew, viewOnly, editing, labelDraft, onLabelDraftChange, onCommitLabel, onCancelEdit, onStartEdit, labelInputRef }: TaskNodeHeaderProps) {
  const durationLabel = (kind === 'video' || kind === 'audio') && durationSeconds != null ? `${durationSeconds.toFixed(1)}s` : undefined
  const mediaLabel = [dimensionLabel, durationLabel].filter(Boolean).join(' · ')
  return (
    <div className="tc-task-node__header flex w-full min-w-0 shrink-0 items-center justify-between gap-2 px-0 text-xs text-muted-foreground" style={{ height: NODE_HEADER_H }}>
      <EditableNodeName kind={kind} label={currentLabel} name="节点名称" editing={editing} draft={labelDraft} viewOnly={viewOnly} onStartEdit={onStartEdit}
        onDraftChange={onLabelDraftChange} onCommit={onCommitLabel} inputRef={labelInputRef}
        className="min-w-0 flex-1 [&>span]:cursor-text"
        onKeyDown={event => handleTaskNameKeyDown(event, onCommitLabel, onCancelEdit)} />
      {!editing && isNew && <Badge variant="secondary">新建</Badge>}
      {!editing && mediaLabel && <span className="tc-task-node__dimensions shrink-0 tabular-nums">{mediaLabel}</span>}
    </div>
  )
}

type EditableTaskNodeHeaderProps = {
  id: string
  kind: TaskNodeKind
  data: Data
  viewOnly: boolean
  isUpload: boolean
  metrics: ReturnType<typeof getNodeRenderMetrics>
  activeResult?: CanvasResult
}

// 标题在整个任务节点生命周期内挂载，局部维护名称草稿、新建标记与媒体信息。
export function EditableTaskNodeHeader({ id, kind, data, viewOnly, isUpload, metrics, activeResult }: EditableTaskNodeHeaderProps) {
  const updateNodeLabel = useRFStore(s => s.updateNodeLabel)
  const currentLabel = typeof data.label === 'string' ? data.label : ''
  const { editing, labelDraft, labelInputRef, onLabelDraftChange, commitLabel, cancelEdit, startEdit } = useTaskNameEditor({
    label: currentLabel, updateNodeLabel, id, viewOnly,
  })
  const isFreshAiChatNode = React.useMemo(() => {
    const enabled = data.aiChatPlanIsNew !== false
    if (!enabled) return false
    const createdAt = typeof data.aiChatPlanCreatedAt === 'string'
      ? String(data.aiChatPlanCreatedAt).trim()
      : ''
    if (!createdAt) return false
    const createdAtMs = Date.parse(createdAt)
    if (!Number.isFinite(createdAtMs)) return false
    return Date.now() - createdAtMs <= 10 * 60 * 1000
  }, [data])
  const { mediaHeight, mediaSize } = metrics
  // 占位与正式结果严格按标记切换来源，正式结果缺字段时不沿用本地值。
  const headerMediaSize = isUpload ? data[CANVAS_UPLOAD_MEDIA_SIZE] as { width: number; height: number } | undefined : mediaSize
  const headerDurationSeconds = isUpload ? data[CANVAS_UPLOAD_DURATION_SECONDS] as number | undefined : activeResult?.duration_seconds
  const isCanvasMediaNode = mediaHeight !== null
  return (
    <TaskNodeHeader
      kind={kind}
      currentLabel={currentLabel}
      isNew={isFreshAiChatNode}
      viewOnly={viewOnly}
      dimensionLabel={isCanvasMediaNode && headerMediaSize ? `${headerMediaSize.width} × ${headerMediaSize.height}` : undefined}
      durationSeconds={headerDurationSeconds}
      editing={editing}
      labelDraft={labelDraft}
      onLabelDraftChange={onLabelDraftChange}
      onCommitLabel={commitLabel}
      onCancelEdit={cancelEdit}
      onStartEdit={startEdit}
      labelInputRef={labelInputRef}
    />
  )
}
