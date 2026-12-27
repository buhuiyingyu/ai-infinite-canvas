// 组装任务卡片、生成操作区、编辑命令及连线端口，主体节点使用独立的视图。
import { useNodePromptDraft } from './taskNode/useNodePromptDraft'
import EntityNode from './EntityNode'
import { CANVAS_UPLOAD_PLACEHOLDER } from '../import/canvasUploadPlaceholder'
import { selectedCanvasResult } from '../canvasContent'
import { FaceAuditIcon } from '@/page/components/FaceAuditIcon'
import { readAssetRegistered } from '@/lib/assets/assetRegistrationFields'
import { resolveCanvasCapability } from '../canvasGenerationState'
import { useUIStore } from '@/stores/uiStore'
import { getNodeRenderMetrics } from '@/page/canvaspage/nodeSizes'
import { canvasColors, canvasRgba } from '@/lib/canvas-colors'
import type { Node, NodeProps } from '@xyflow/react'
import { useStore } from '@xyflow/react'
import React from 'react'
import { useCanvasModelCatalogStore } from '@/stores/canvasModelCatalogStore'
import { CanvasTryActions } from './CanvasTryActions'
import { NodeShell } from './NodeShell'

import { useCanvasRenderContext } from '@/page/canvaspage/CanvasRenderContext'
import { useTaskNodeVisibility } from './taskNode/useTaskNodeVisibility'
import { GenerationOverlay } from './taskNode/components/GenerationOverlay'
import { GenerationErrorContent } from './taskNode/components/GenerationErrorContent'
import { TaskNodeBottomPanel } from './taskNode/components/TaskNodeBottomPanel'
import { useTaskNodeSubmission } from './taskNode/useTaskNodeSubmission'
import type { NodePromptMediaInput } from './function/nodePromptReferences'
import { TaskNodeHandles } from './taskNode/components/TaskNodeHandles'
import { EditableTaskNodeHeader } from './taskNode/components/TaskNodeHeader'
import { TaskNodeToolbar } from './taskNode/components/TaskNodeToolbar'
import { TextNodeResizeControl } from './taskNode/components/TextNodeResizeControl'
import { useVideoFrameSamples } from './function/video-frames'
import { useTaskNodeActions } from './taskNode/useTaskNodeActions'
import { isPoseEditorEligibleKind } from './taskNode/poseEditorVisibility'
import { getTaskNodeCoreType, getTaskNodeSchema } from './taskNodeSchema'
import type { Data } from './function/actionHelpers'
import { TaskImageEditors } from './taskNode/components/TaskImageEditors'
import { TaskMediaContent } from './taskNode/components/TaskMediaContent'
import { useTaskMentionOptions } from './taskNode/useTaskMentionOptions'
import { useTaskTextEditing } from './taskNode/useTaskTextEditing'

export type TaskNodeType = Node<Data, 'taskNode'>

// 避免其他节点移动时重新渲染卡片，保留尺寸、归组和交互权限变化。
const areTaskNodePropsEqual = (prev: NodeProps<TaskNodeType>, next: NodeProps<TaskNodeType>) => {
  if (prev.id !== next.id) return false
  if (prev.selected !== next.selected) return false
  if (prev.dragging !== next.dragging) return false
  if (prev.data !== next.data) return false
  if (prev.width !== next.width) return false
  if (prev.height !== next.height) return false
  if (prev.isConnectable !== next.isConnectable) return false
  if (prev.parentId !== next.parentId) return false
  return true
}

const PromptSampleDrawer = React.lazy(() => import('@/page/canvaspage/components/PromptSampleDrawer').then((module) => ({
  default: module.PromptSampleDrawer,
})))
const VideoResultModal = React.lazy(() => import('./taskNode/VideoResultModal').then((module) => ({
  default: module.VideoResultModal,
})))
const TextContent = React.lazy(() => import('./taskNode/components/TextContent').then((module) => ({
  default: module.TextContent,
})))

// 渲染任务卡片与失败原因。文本正文只展示所选结果，已选 Skill 交给生成操作区展示。
// 仅普通媒体内容贴合外壳内沿，上传占位和正式结果独立计算，不相互补值或回写图。
function TaskNodeInner({ id, data, selected, dragging, width, height, isConnectable }: NodeProps<TaskNodeType>) {
  // 仅选中节点订阅缩放，以保持外描边的屏幕粗细，不参与节点尺寸和连线计算。
  const selectionZoom = useStore(state => selected ? state.transform[2] : 1)
  const schema = React.useMemo(() => getTaskNodeSchema(typeof data?.kind === 'string' ? data.kind : null), [data?.kind])
  const kind = schema.kind
  const coreKind = getTaskNodeCoreType(kind)!
  // 仅上传占位代表正在上传的文件；Job 查询占位及已上传素材的后续生成不据此标为上传失败。
  const isUpload = data[CANVAS_UPLOAD_PLACEHOLDER] === true
  const canvasConfig = useCanvasModelCatalogStore(state => state.config)
  // 占位文案仅依赖当前配置与 inputs，无需额外订阅整张画布或统计素材。
  const configuredPlaceholder = canvasConfig?.capabilities.find(item => item.id === resolveCanvasCapability(data.inputs))?.placeholder
  const isAudioNode = schema.features.includes('audio')
  const isPlainTextNode = coreKind === 'text'
  const isVideoNode = coreKind === 'video'

  const viewOnly = useUIStore(s => s.viewOnly)
  const draft = useNodePromptDraft(id, data, isPlainTextNode, viewOnly)
  const { prompt, setPrompt, textPromptMediaInputs, updateBottomPanelPrompt, nodeSkill, changeNodeSkill, promptSamples } = draft
  const textFontSize = Math.max(12, Math.min(48, Number(data.textFontSize) || 16))
  const textFontWeight = Math.max(300, Math.min(800, Number(data.textFontWeight) || 500))
  const [sampleCount] = React.useState((data.sampleCount as number | undefined) || 1)
  const results = React.useMemo(() => Array.isArray(data.content?.results)
    ? data.content.results.filter(item => item.media_type === kind) : [], [data.content, kind])
  const activeResult = selectedCanvasResult(data)
  // 节点展示只读取所选文本结果，未生成时不把输入提示词当成正文。
  const textNodeResultText = isPlainTextNode && typeof activeResult?.text === 'string' ? activeResult.text : ''
  const selectedResultId = data.content?.selected_result_id
  const primaryImageUrl = kind === 'image' ? activeResult?.http_url : undefined
  const { frameSamples, cleanupFrameSamples, handleCaptureVideoFrames } = useVideoFrameSamples(isVideoNode ? activeResult : undefined)
  const { selectedNodeCount } = useCanvasRenderContext()
  const isSingleSelectionActive = Boolean(selected && !dragging && selectedNodeCount <= 1)
  const {
    status, showGenerationOverlay, isUploadingImage, mediaProcessing, failedContentKind,
    showTopToolbar, showBottomToolbar, hideTryActions, setTextGenerationOpen,
  } = useTaskNodeVisibility({ id, data, coreKind, textNodeResultText, isSingleSelectionActive, viewOnly })
  const mentionSuggestionOptions = useTaskMentionOptions(id, isSingleSelectionActive)

  const metrics = getNodeRenderMetrics({
    kind, coreType: coreKind, data, size: { width, height },
    mediaProcessing,
  })
  const { w: nodeWidth, h: nodeHeight, mediaHeight, fixedMediaSize } = metrics
  const textEditor = useTaskTextEditing(id, viewOnly, isPlainTextNode, showBottomToolbar)
  const {
    nodeShellRef, blurActiveEditableElement, textContentRef, handleTextWheelCapture,
    textEditing, isBottomPanelVisible, handleTextDraftChange, handleTextPreviewDoubleClick,
    commitTextEditing,
  } = textEditor
  const { handleSchemaExecute, runNode, imageEditorsRef, videoHistory } = useTaskNodeActions({
    id, schema, coreKind, draft, textEditor, setTextGenerationOpen, primaryImageUrl, sampleCount, handleCaptureVideoFrames,
  })
  const submission = useTaskNodeSubmission({ nodeId: id, nodeType: coreKind, status, viewOnly,
    active: showBottomToolbar || Boolean(failedContentKind), onRun: runNode })

  return (
    <div
      ref={nodeShellRef}
      className="tc-task-node"
      onPointerDownCapture={blurActiveEditableElement}
      style={{
        border: 'none',
        borderRadius: 12,
        padding: 0,
        background: 'transparent',
        color: canvasColors.foreground,
        boxShadow: 'none',
        backdropFilter: 'none',
        transition: 'box-shadow 180ms ease',
        position: 'relative',
        outline: 'none',
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        minHeight: 0,
        width: nodeWidth,
        maxWidth: nodeWidth,
        ...(isPlainTextNode || isAudioNode || fixedMediaSize ? { height: nodeHeight } : null),
      } as React.CSSProperties}
    >
      <EditableTaskNodeHeader
        id={id}
        kind={kind}
        data={data}
        viewOnly={viewOnly}
        isUpload={isUpload}
        metrics={metrics}
        activeResult={activeResult}
      />
      <TaskNodeToolbar
        id={id}
        data={data}
        coreKind={coreKind}
        draft={draft}
        textEditing={textEditing}
        visible={showTopToolbar}
        viewOnly={viewOnly}
        onExecute={handleSchemaExecute}
      />
      <TaskNodeHandles kind={kind} isConnectable={isConnectable && !viewOnly} />
      {isPlainTextNode && isSingleSelectionActive && !viewOnly && !textEditing && (
        <TextNodeResizeControl id={id} nodeWidth={nodeWidth} nodeHeight={nodeHeight} />
      )}
      <NodeShell
        selected={Boolean(selected)}
        selectionZoom={selectionZoom}
        style={{ borderRadius: coreKind === 'image' ? 8 : coreKind === 'text' ? 10 : 12, padding: metrics.flushMedia ? 0 : undefined }}
        className={isPlainTextNode ? 'flex-1 overflow-hidden p-4' : isAudioNode || fixedMediaSize ? 'flex-1' : undefined}
        onWheelCapture={isPlainTextNode ? handleTextWheelCapture : undefined}
      >
        {readAssetRegistered(activeResult) === true && <FaceAuditIcon aria-label="人脸审核通过" className="absolute right-2 top-2 z-10 text-primary" />}
        <GenerationOverlay
          visible={showGenerationOverlay}
          status={status}
        />
        {isPlainTextNode && !failedContentKind && (
          <React.Suspense fallback={null}>
            <TextContent
              onSkillChange={viewOnly ? undefined : changeNodeSkill}
              isEditing={textEditing}
              text={textNodeResultText}
              textFontSize={textFontSize}
              textFontWeight={textFontWeight as React.CSSProperties['fontWeight']}
              contentRef={textContentRef}
              onStartEditing={handleTextPreviewDoubleClick}
              onDraftChange={handleTextDraftChange}
              onCommit={commitTextEditing}
              // Escape 和失焦都提交当前草稿。
              onCancel={commitTextEditing}
            />
          </React.Suspense>
        )}
        {/* 失败信息取完整回执映射出的 lastError，不与空白素材和 Try 重叠。 */}
        {failedContentKind ? <GenerationErrorContent kind={failedContentKind} isUpload={isUpload} error={data.generationError ?? data.lastError} height={mediaHeight ?? undefined}
          retry={!viewOnly && data.source === 'generate' && !isUpload && coreKind !== 'audio' ? submission : undefined} /> : !isPlainTextNode && (
          <TaskMediaContent
            id={id}
            data={data}
            schema={schema}
            metrics={metrics}
            selected={isSingleSelectionActive}
            viewOnly={viewOnly}
            uploading={isUploadingImage}
            activeResult={activeResult}
            results={results}
            frameSamples={frameSamples}
            cleanupFrameSamples={cleanupFrameSamples}
          />
        )}
        <CanvasTryActions nodeId={id} kind={coreKind} viewOnly={viewOnly} hidden={hideTryActions || (isPlainTextNode && textEditing)} onExecute={handleSchemaExecute} />
      </NodeShell>
      {/* 空任务节点的操作区由独立组件维护。 */}
      <TaskNodeBottomPanel
        visible={isBottomPanelVisible}
        nodeId={id}
        nodeType={coreKind}
        status={status}
        viewOnly={viewOnly}
        prompt={prompt}
        mediaInputs={isPlainTextNode ? textPromptMediaInputs : data.inputs?.media_inputs as NodePromptMediaInput[] | undefined}
        setPrompt={setPrompt}
        onUpdatePrompt={updateBottomPanelPrompt}
        placeholder={configuredPlaceholder}
        skill={nodeSkill}
        onSkillChange={changeNodeSkill}
        mentionOptions={mentionSuggestionOptions}
        onMentionApplied={draft.handleMentionApplied}
        submission={submission}
      />
      {promptSamples.opened && (
        <React.Suspense fallback={null}>
          <PromptSampleDrawer nodeKind={kind} {...promptSamples} />
        </React.Suspense>
      )}
      {isPoseEditorEligibleKind(kind) && (
        <TaskImageEditors
          ref={imageEditorsRef}
          id={id}
          data={data}
          active={isSingleSelectionActive}
          prompt={prompt}
          setPrompt={setPrompt}
          sampleCount={sampleCount}
          basePoseImage={primaryImageUrl ?? ''}
          hasImages={results.length > 0}
        />
      )}
      {isVideoNode && videoHistory.opened && (
        <React.Suspense fallback={null}>
          <VideoResultModal
            {...videoHistory}
            videos={results}
            selectedResultId={selectedResultId}
            galleryCardBackground="var(--card)"
            mediaFallbackSurface="var(--muted)"
            mediaFallbackText={canvasRgba(canvasColors.muted, 0.85)}
          />
        </React.Suspense>
      )}
    </div>
  )
}

// Entity 的视图结构独立于生成任务控件，在挂载普通编辑器前按类型分发。
function TaskNode(props: NodeProps<TaskNodeType>) {
  return props.data.kind === 'entity' ? <EntityNode {...props} /> : <TaskNodeInner {...props} />
}

export default React.memo(TaskNode, areTaskNodePropsEqual)
