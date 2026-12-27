// 按任务类型展示图片、视频和音频内容，保留原生控件选中和候选素材交互。
import React from 'react'
import { canvasColors } from '@/lib/canvas-colors'
import { useRFStore } from '@/stores/canvasStore'
import type { CanvasResult } from '../../../canvasContent'
import type { getNodeRenderMetrics } from '../../../nodeSizes'
import type { Data } from '../../function/actionHelpers'
import { selectNodeResult } from '../../function/select-result'
import { selectNodeFromContent } from '../../nodeContentSelection'
import type { TaskNodeSchema } from '../../taskNodeSchema'
import { renderFeatureBlocks } from '../featureRenderers'
import type { FrameSample } from '../types'
import { VideoContent } from './VideoContent'

type Props = {
  id: string
  data: Data
  schema: TaskNodeSchema
  metrics: ReturnType<typeof getNodeRenderMetrics>
  selected: boolean
  viewOnly: boolean
  uploading: boolean
  activeResult?: CanvasResult
  results: CanvasResult[]
  frameSamples: FrameSample[]
  cleanupFrameSamples: () => void
}

// 图片的镜头编号允许使用正整数或对应的数字字符串。
function normalizePositiveSequenceNo(value: unknown): number | null {
  const numeric = typeof value === 'number'
    ? value
    : typeof value === 'string' && value.trim()
      ? Number(value.trim())
      : Number.NaN
  if (!Number.isFinite(numeric) || numeric <= 0) return null
  return Math.max(1, Math.trunc(numeric))
}

// 仅渲染节点声明的媒体能力，上传遮罩和选中结果沿用父节点的同一份判断。
export function TaskMediaContent({
  id, data, schema, metrics, selected, viewOnly, uploading, activeResult, results, frameSamples, cleanupFrameSamples,
}: Props) {
  const { kind } = schema
  const { w: nodeWidth, mediaHeight, fixedMediaSize } = metrics
  const selectedResultId = data.content?.selected_result_id
  const updateNodeData = useRFStore(state => state.updateNodeData)
  // 原生音频控件保留独立交互热区，按下时仍同步节点选中。
  const handleRequestContentSelect = React.useCallback((event: React.PointerEvent<HTMLElement>) => {
    selectNodeFromContent(id, viewOnly, event)
  }, [id, viewOnly])

  return renderFeatureBlocks(schema.features, {
    videoContent: kind === 'video' ? (
      <VideoContent
        results={results}
        selectedResultId={selectedResultId}
        placeholderHeight={mediaHeight!}
        fixedFrame={fixedMediaSize}
        frameSamples={frameSamples}
        cleanupFrameSamples={cleanupFrameSamples}
        mediaOverlayText={canvasColors.foreground}
        mediaFallbackSurface="var(--muted)"
        inlineDividerColor="var(--border)"
        videoSurface="var(--muted)"
      />
    ) : null,
    // 图片主图交给 React Flow 拖动，候选卡片保留素材拖出行为。
    imageProps: {
      nodeId: id,
      nodeKind: kind,
      nodeLabel: typeof data.label === 'string' ? data.label : '',
      sequenceNo: normalizePositiveSequenceNo(data.shotNo) ?? normalizePositiveSequenceNo(data.shotIndex),
      selected,
      nodeWidth,
      placeholderHeight: mediaHeight!,
      fixedFrame: fixedMediaSize,
      variantsOpen: Boolean(data.variantsOpen),
      results,
      selectedResultId,
      onSelectPrimary: resultId => selectNodeResult(id, resultId),
      showStateOverlay: kind === 'image' && uploading,
      stateLabel: uploading ? '上传中' : null,
      onUpdateNodeData: patch => updateNodeData(id, patch),
      mediaCardShadow: 'var(--shadow-sm)',
      mediaOverlayText: canvasColors.foreground,
    },
    audioProps: {
      url: activeResult?.media_type === 'audio' ? activeResult.http_url : undefined,
      title: activeResult?.name,
      durationSeconds: activeResult?.duration_seconds,
      onRequestSelect: handleRequestContentSelect,
    },
  })
}
