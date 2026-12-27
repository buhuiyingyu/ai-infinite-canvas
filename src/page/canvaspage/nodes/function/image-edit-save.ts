// 协调图片编辑保存，只有已托管主图和上传成功的派生图才能写入节点。
import { useRFStore } from '@/stores/canvasStore'
import { useUIStore } from '@/stores/uiStore'
import { adjacentCanvasPosition } from '../../canvasPlacement'
import { captureCanvasInteraction } from '../../canvasNodeFocus'
import type { Node } from '@xyflow/react'
import { toast } from '@/components/toast'
import type { UsePoseEditorOptions } from '@/page/canvaspage/nodes/function/image-edit-types'
import { isRemoteUrl } from '@/page/canvaspage/nodes/taskNode/utils'
import React from 'react'

export type UseImageEditSaveOptions = {
  canvasRef: React.RefObject<HTMLCanvasElement | null>
  editMode: "pose" | "depth" | "size"
  activeBaseImageUrl: string
  setUploading: React.Dispatch<React.SetStateAction<boolean>>
  depthPrompt: string
  promptInput: string
  options: UsePoseEditorOptions
  selectedSizeDimensions: { width: number; height: number; label: string }
  exportResizedImage: () => Promise<Node>
  setOpen: React.Dispatch<React.SetStateAction<boolean>>
  selectedImageEditSize: string
  uploadCanvasAsset: (canvas: HTMLCanvasElement, filename: string, failureMessage: string) => Promise<string>
  maskEnabled: boolean
  maskDirty: boolean
  createDepthFocusGuideUrl: () => Promise<string | null>
}

// 保存姿势、局部引导或尺寸编辑结果；本地主图及上传异常均阻止结果回写。
export function useImageEditSave(bindings: UseImageEditSaveOptions) {
  const { canvasRef, editMode, activeBaseImageUrl, setUploading, depthPrompt, promptInput, options, selectedSizeDimensions, exportResizedImage, setOpen, selectedImageEditSize, uploadCanvasAsset, maskEnabled, maskDirty, createDepthFocusGuideUrl } = bindings
  return React.useCallback(async () => {
    const canvas = canvasRef.current
    if (editMode === 'pose' && !canvas) {
      toast('姿势画布未就绪，请重试', 'error')
      return
    }
    if (activeBaseImageUrl.trim() && !isRemoteUrl(activeBaseImageUrl) && !/^\/(?!\/)/.test(activeBaseImageUrl)) {
      // 本地编辑输入不能被当成已托管素材保存，即使派生参考图可以上传也须停止。
      toast('请先通过上传接口获取可访问的主图地址', 'error')
      return
    }
    const started = useUIStore.getState()
    if (started.viewOnly || !useRFStore.getState().nodes.some(node => node.id === options.nodeId)) return
    const insertion = { canvasProjectId: started.currentProject?.id, canvasFlowId: started.currentFlow.id,
      interactionVersion: captureCanvasInteraction(), position: adjacentCanvasPosition(useRFStore.getState().nodes, options.nodeId) }
    // 导出和上传会跨越画布切换或删除；每次等待结束后复核来源。
    const isCurrent = () => {
      const current = useUIStore.getState()
      return !current.viewOnly && current.currentProject?.id === insertion.canvasProjectId && current.currentFlow.id === insertion.canvasFlowId
        && useRFStore.getState().nodes.some(node => node.id === options.nodeId)
    }
    setUploading(true)
    try {
      const mergedPrompt = (editMode === 'depth' ? depthPrompt : promptInput).trim() || (options.promptValue || '')
      if (mergedPrompt && options.onPromptSave) {
        options.onPromptSave(mergedPrompt)
      }
      if (editMode === 'size') {
        const canvasResizeSize = `${selectedSizeDimensions.width}x${selectedSizeDimensions.height}`
        options.onCanvasResizeSizeChange?.(canvasResizeSize)
        const resizedNode = await exportResizedImage()
        if (!isCurrent()) return
        options.updateNodeData(options.nodeId, {
          canvasResizeSize,
          poseMaskUrl: null,
        })
        options.onPoseSaved?.({
          insertion,
          mode: 'size',
          poseStickmanUrl: null,
          poseReferenceImages: [],
          baseImageUrl: activeBaseImageUrl,
          prompt: mergedPrompt,
          imageEditSize: canvasResizeSize,
          resizedNode,
        })
        toast('尺寸调整已生成新图', 'success')
        setOpen(false)
        return
      }
      options.onImageEditSizeChange?.(selectedImageEditSize)
      let remoteUrl: string | null = null
      if (editMode === 'pose') {
        remoteUrl = await uploadCanvasAsset(canvas!, 'pose-stickman.png', '生成参考图失败')
        if (!isCurrent()) return
      }

      let maskUrl: string | null = null
      if (maskEnabled && maskDirty) {
        maskUrl = await createDepthFocusGuideUrl()
        if (!isCurrent()) return
      }

      const refs = Array.from(
        new Set(
          [
            activeBaseImageUrl.trim(),
            remoteUrl?.trim() || null,
            ...(options.poseReferenceImages || []).filter(isRemoteUrl),
          ].filter((value): value is string => typeof value === 'string' && value.trim().length > 0),
        ),
      ).slice(0, 3)
      options.updateNodeData(options.nodeId, {
        poseStickmanUrl: remoteUrl,
        poseReferenceImages: refs,
        poseMaskUrl: maskUrl,
      })
      if (options.onPoseSaved) {
        options.onPoseSaved({
          insertion,
          mode: editMode,
          poseStickmanUrl: remoteUrl,
          poseReferenceImages: refs,
          baseImageUrl: activeBaseImageUrl,
          maskUrl,
          prompt: mergedPrompt,
          imageEditSize: selectedImageEditSize,
        })
      }
      toast('图片编辑参考已保存，将作为 Nano Banana 图像编辑参考', 'success')
      setOpen(false)
    } catch (err: any) {
      console.error('handleApplyPose error', err)
      toast(err?.message || '图片编辑参考保存失败', 'error')
    } finally {
      setUploading(false)
    }
  }, [activeBaseImageUrl, options, maskDirty, promptInput, editMode, depthPrompt, selectedImageEditSize, exportResizedImage, maskEnabled, createDepthFocusGuideUrl, uploadCanvasAsset])
}
