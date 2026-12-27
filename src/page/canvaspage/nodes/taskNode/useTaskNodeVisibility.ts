// 协调普通任务节点的生成遮罩、失败展示和顶部、底部、Try 操作入口。
import React from 'react'
import { useUIStore } from '@/stores/uiStore'
import { useRFStore } from '@/stores/canvasStore'
import { getPendingUploadHandlesByOwnerNodeId, useUploadRuntimeStore } from '@/stores/uploadRuntimeStore'
import { canvasSubmissionKey, useCanvasSubmissionState } from '../../runner/canvasGeneration'
import { shouldHideNonGenerationNodeActions } from '../../canvasGenerationState'
import type { Data } from '../function/actionHelpers'
import type { TaskNodeCoreType } from '../taskNodeSchema'

type VisibilityOptions = {
  id: string
  data: Data
  coreKind: TaskNodeCoreType
  textNodeResultText: string
  isSingleSelectionActive: boolean
  viewOnly: boolean
}

// 显示状态跟随当前节点，发送与重试的互斥仍由 useTaskNodeSubmission 维护。
export function useTaskNodeVisibility({ id, data, coreKind, textNodeResultText, isSingleSelectionActive, viewOnly }: VisibilityOptions) {
  const projectId = useUIStore(s => s.currentProject?.id)
  const flowId = useUIStore(s => s.currentFlow.id)
  const submissionKey = canvasSubmissionKey(projectId, flowId, id, data?.kind)
  const submitting = useCanvasSubmissionState(s => s[submissionKey] === true)
  const status = submitting ? 'submitting' : data?.generationError ? 'error' : data?.status ?? 'idle'
  const showGenerationOverlay = status === 'submitting' || status === 'running' || status === 'queued'
  const failedContentKind = status === 'error' ? coreKind : null
  const nodePendingUploadCount = useUploadRuntimeStore(
    React.useCallback(
      (state) => {
        void state.handlesById
        return getPendingUploadHandlesByOwnerNodeId(id).length
      },
      [id],
    ),
  )
  const isUploadingImage = nodePendingUploadCount > 0
  const mediaProcessing = showGenerationOverlay || isUploadingImage
  const hideNonGenerationActions = shouldHideNonGenerationNodeActions(data, mediaProcessing)
  const isPlainTextNode = coreKind === 'text'
  const hasMaterialResource = isPlainTextNode ? Boolean(textNodeResultText.trim()) : Boolean(data.content?.results?.length)
  const [textGenerationOpen, setTextGenerationOpen] = React.useState(false)
  // Job 成功回写后结束生成交互，只展示正文；失败时保留操作区供用户重试。
  React.useEffect(() => {
    if (isPlainTextNode && status === 'success') setTextGenerationOpen(false)
  }, [isPlainTextNode, status, data.taskId])
  // 只检查直接入线，不检查来源的内容、类型或状态；发送条件仍由现有生成校验负责。
  const hasIncomingEdge = useRFStore(React.useCallback(state =>
    isPlainTextNode && state.edges.some(edge => edge.target === id), [id, isPlainTextNode]))
  React.useEffect(() => {
    // 只自动打开，不随断线或清空关闭；继续复用本次挂载内的草稿与生成交互。
    if (isPlainTextNode && !viewOnly && !hasMaterialResource && hasIncomingEdge) setTextGenerationOpen(true)
  }, [isPlainTextNode, viewOnly, hasMaterialResource, hasIncomingEdge])

  // 有内容且未被生成遮罩覆盖时才展示顶部工具栏。
  const showTopToolbar = !hideNonGenerationActions && isSingleSelectionActive && hasMaterialResource && !showGenerationOverlay
  // 空文本与其他空任务一样直接展示操作区；手动或由上游打开后保留，断线及草稿输入均不收起。
  // 离开单选或拖动仅隐藏面板，保留生成入口状态供重新选中后继续操作。
  // 非生成节点的加载／异常不提供生成入口；生成失败仍沿用原面板和输入恢复规则。
  const showBottomToolbar = !hideNonGenerationActions && isSingleSelectionActive && (!hasMaterialResource || (isPlainTextNode && (textGenerationOpen || Boolean(failedContentKind))))
  const hideTryActions = hideNonGenerationActions || Boolean(failedContentKind) || (isPlainTextNode && textGenerationOpen)
  return {
    status, showGenerationOverlay, isUploadingImage, mediaProcessing, failedContentKind,
    showTopToolbar, showBottomToolbar, hideTryActions, setTextGenerationOpen,
  }
}
