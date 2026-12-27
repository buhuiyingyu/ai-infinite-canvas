// 协调任务节点工具栏、Try、编辑器和生成入口，共用动作分发与弹窗状态。
import React from 'react'
import { useRFStore } from '@/stores/canvasStore'
import type { CanvasResult } from '../../canvasContent'
import { submitCanvasJob } from '../../runner/canvasGeneration'
import { nodeActionList } from '../action/action'
import { createNodeActionContext } from '../function/context'
import { dispatchNodeAction } from '../function/dispatch'
import { useBuildFeaturePatch } from '../function/run'
import { selectNodeResult } from '../function/select-result'
import type { NodeActionModule, ToolbarLeafAction } from '../function/types'
import type { TaskNodeCoreType, TaskNodeSchema } from '../taskNodeSchema'
import type { TaskImageEditorHandle } from './components/TaskImageEditors'
import { isPoseEditorEligibleKind } from './poseEditorVisibility'
import type { useNodePromptDraft } from './useNodePromptDraft'
import type { useTaskTextEditing } from './useTaskTextEditing'

type TaskNodeActionOptions = {
  id: string
  schema: TaskNodeSchema
  coreKind: TaskNodeCoreType
  draft: Pick<ReturnType<typeof useNodePromptDraft>, 'prompt' | 'setPrompt' | 'getTextPromptForSubmission' | 'openPromptSamples'>
  textEditor: Pick<ReturnType<typeof useTaskTextEditing>, 'textEditing' | 'startTextEditing' | 'commitTextEditing' | 'selectTextNodeForAction'>
  setTextGenerationOpen: (open: boolean) => void
  primaryImageUrl?: string | null
  sampleCount: number
  handleCaptureVideoFrames: () => Promise<void>
}

// 仅在触发动作时构建节点上下文，图片编辑器通过挂载中的引用打开。
export function useTaskNodeActions({
  id, schema, coreKind, draft, textEditor, setTextGenerationOpen, primaryImageUrl, sampleCount, handleCaptureVideoFrames,
}: TaskNodeActionOptions) {
  const { kind } = schema
  const { prompt, setPrompt, getTextPromptForSubmission } = draft
  const { textEditing, startTextEditing, commitTextEditing, selectTextNodeForAction } = textEditor
  const hasImage = schema.features.includes('image')
  const hasSampleCount = schema.features.includes('sampleCount')
  const supportsReversePrompt = schema.features.includes('reversePrompt')
  const isPlainTextNode = coreKind === 'text'
  const runSelected = useRFStore(s => s.runSelected)
  const [, setReversePromptLoading] = React.useState(false)
  const imageEditorsRef = React.useRef<TaskImageEditorHandle>(null)
  const [videoExpanded, setVideoExpanded] = React.useState(false)
  const buildFeaturePatch = useBuildFeaturePatch({ id, hasSampleCount, sampleCount })

  // 图片编辑器只随图片节点挂载，其他类型沿用原来的不支持提示。
  const openPoseEditor = React.useCallback(() => {
    if (!isPoseEditorEligibleKind(kind)) throw new Error('当前节点不支持图片编辑')
    imageEditorsRef.current?.openPoseEditor()
  }, [kind])

  // 接口控制的顶部按钮与节点内控件共用运行态上下文，并执行按钮直接绑定的处理文件。
  function handleSchemaExecute(action: Pick<ToolbarLeafAction<NodeActionModule>, 'id' | 'handlerFile'>) {
    void dispatchNodeAction(createNodeActionContext(id, {
      openHistory: () => setVideoExpanded(true),
      openPromptSamples: draft.openPromptSamples,
      run: { prompt, isPlainTextNode, hasImage, buildFeaturePatch, setPrompt, runSelected },
      reverse: supportsReversePrompt ? {
        imageUrl: primaryImageUrl ?? '',
        setPrompt,
        setLoading: setReversePromptLoading,
      } : undefined,
      commands: {
        imageEdit: openPoseEditor,
        cameraAngle: () => imageEditorsRef.current?.openCameraEditor(),
        lightingEdit: () => imageEditorsRef.current?.openLightingEditor(),
        videoFrames: handleCaptureVideoFrames,
        editText: isPlainTextNode ? () => { if (textEditing) commitTextEditing(); else startTextEditing() } : undefined,
        openTextEditor: isPlainTextNode ? () => {
          selectTextNodeForAction()
          startTextEditing()
        } : undefined,
        openGenerationPanel: isPlainTextNode ? () => {
          selectTextNodeForAction()
          if (textEditing) commitTextEditing()
          setTextGenerationOpen(true)
        } : undefined,
      },
    }), action)
  }
  // 文本任务提交时重新核对引用，图片和视频沿用当前提示词，其他入口按原动作运行。
  async function runNode() {
    if (isPlainTextNode) {
      // 刷新后的失败文本也可直接发送，清理错误后继续保留当前操作区。
      setTextGenerationOpen(true)
      const input = getTextPromptForSubmission()
      await submitCanvasJob(coreKind, id, input.prompt, { mediaInputsDraft: input.mediaInputs })
    } else if (coreKind === 'image' || coreKind === 'video') {
      await submitCanvasJob(coreKind, id, prompt, {})
    } else {
      const action = nodeActionList.find(item => item.id === 'run')
      if (action) handleSchemaExecute(action)
    }
  }

  // 视频历史只预览点击项的 HTTP 地址，不替换为当前主结果。
  function previewVideo(video: CanvasResult) {
    const action = nodeActionList.find(item => item.id === 'preview')
    if (!action) return
    void dispatchNodeAction(createNodeActionContext(id, {
      getMedia: () => video.http_url ? { url: video.http_url, kind: 'video', name: video.name ?? undefined } : null,
    }), action)
  }

  return {
    handleSchemaExecute, runNode, imageEditorsRef,
    videoHistory: {
      opened: videoExpanded,
      onClose: () => setVideoExpanded(false),
      onSelectPrimary: (resultId: string) => { selectNodeResult(id, resultId); setVideoExpanded(false) },
      onPreview: previewVideo,
    },
  }
}
