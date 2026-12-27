// 管理图片节点编辑器的本地尺寸、延迟打开请求和两类编辑结果的提交。
import React from 'react'
import { useRFStore } from '@/stores/canvasStore'
import { useUIStore } from '@/stores/uiStore'
import { readCanvasNodeModel } from '../../../canvasConfigRuntime'
import type { Data } from '../../function/actionHelpers'
import { savePoseCanvasResizeSize, savePoseImageEditSize, savePosePrompt, usePoseSaved } from '../../function/image-edit'
import { useApplyImageViewEdit } from '../../function/image-view-apply'
import {
  DEFAULT_CANVAS_RESIZE_SIZE,
  DEFAULT_IMAGE_EDIT_SIZE,
  IMAGE_EDIT_SIZE_OPTIONS,
  normalizeCanvasResizeSize,
  normalizeImageEditSize,
} from '../imageEditSize'
import type { ImageViewEditorHandle } from '../ImageViewEditorHost'
import type { PoseEditorHandle } from '../PoseEditorHost'

const PoseEditorHost = React.lazy(() => import('../PoseEditorHost').then((module) => ({
  default: module.PoseEditorHost,
})))
const ImageViewEditorHost = React.lazy(() => import('../ImageViewEditorHost').then((module) => ({
  default: module.ImageViewEditorHost,
})))

export type TaskImageEditorHandle = {
  openPoseEditor: () => void
  openCameraEditor: () => void
  openLightingEditor: () => void
}

type Props = {
  id: string
  data: Data
  active: boolean
  prompt: string
  setPrompt: React.Dispatch<React.SetStateAction<string>>
  sampleCount: number
  basePoseImage: string
  hasImages: boolean
}

// 图片卡片取消单选时仅卸载弹窗宿主，保留编辑尺寸和保存回调的节点生命周期。
export const TaskImageEditors = React.forwardRef<TaskImageEditorHandle, Props>(function TaskImageEditors(
  { id, data, active, prompt, setPrompt, sampleCount, basePoseImage, hasImages }, ref,
) {
  const currentProject = useUIStore(state => state.currentProject)
  const updateNodeData = useRFStore(state => state.updateNodeData)
  const addNode = useRFStore(state => state.addNode)
  const activeModelKey = readCanvasNodeModel(data)
  const poseStickmanUrl = data.poseStickmanUrl as string | undefined
  const poseReferenceImages = data.poseReferenceImages as string[] | undefined
  const [imageEditSize, setImageEditSize] = React.useState<string>(() =>
    normalizeImageEditSize(data.imageEditSize ?? DEFAULT_IMAGE_EDIT_SIZE),
  )
  const [canvasResizeSize, setCanvasResizeSize] = React.useState<string>(() =>
    normalizeCanvasResizeSize(data.canvasResizeSize ?? DEFAULT_CANVAS_RESIZE_SIZE),
  )
  React.useEffect(() => {
    const next = normalizeImageEditSize(data.imageEditSize ?? DEFAULT_IMAGE_EDIT_SIZE)
    setImageEditSize((prev) => (prev === next ? prev : next))
  }, [data.imageEditSize])
  React.useEffect(() => {
    const next = normalizeCanvasResizeSize(data.canvasResizeSize ?? canvasResizeSize)
    setCanvasResizeSize((prev) => (prev === next ? prev : next))
  }, [data.canvasResizeSize, canvasResizeSize])
  const handleApplyImageViewEdit = useApplyImageViewEdit({ basePoseImage, updateNodeData, id, data, imageEditSize, addNode, prompt, sampleCount })
  const imageViewEditorRef = React.useRef<ImageViewEditorHandle | null>(null)
  // 相机和打光共用图片视角编辑器。
  const openCameraEditor = React.useCallback(() => imageViewEditorRef.current?.openCamera(), [])
  // 通过已挂载的编辑器打开打光模式。
  const openLightingEditor = React.useCallback(() => imageViewEditorRef.current?.openLighting(), [])
  const imageEditResolutionOptions = React.useMemo(
    () =>
      IMAGE_EDIT_SIZE_OPTIONS.map((option) => ({
        value: option.value,
        label: option.label,
      })),
    [],
  )
  const [editingShotSourceIndex, setEditingShotSourceIndex] = React.useState<number | null>(null)
  const editingShotSourceIndexRef = React.useRef<number | null>(null)
  React.useEffect(() => {
    editingShotSourceIndexRef.current = editingShotSourceIndex
  }, [editingShotSourceIndex])
  const handlePoseSaved = usePoseSaved({
    prompt, data, imageEditSize, editingShotSourceIndexRef, updateNodeData, id,
    imageModel: activeModelKey, kind: 'image', setEditingShotSourceIndex, addNode,
    currentProject, editingShotSourceIndex, sampleCount,
  })

  const poseEditorRef = React.useRef<PoseEditorHandle | null>(null)
  const pendingPoseEditorOpenRef = React.useRef(false)
  // 弹窗模块仍在延迟加载时记住点击，挂载后只执行一次打开命令。
  const setPoseEditorHandle = React.useCallback((handle: PoseEditorHandle | null) => {
    poseEditorRef.current = handle
    if (handle && pendingPoseEditorOpenRef.current) {
      pendingPoseEditorOpenRef.current = false
      handle.open()
    }
  }, [])
  // 图片编辑按钮复用姿态编辑器；模块尚未挂载时等待 ref，而非丢弃点击。
  const openPoseEditor = React.useCallback(() => {
    if (poseEditorRef.current) poseEditorRef.current.open()
    else pendingPoseEditorOpenRef.current = true
  }, [])
  // 切换选区后撤销尚未完成的弹窗打开请求，避免再次选中时误弹出。
  React.useEffect(() => {
    if (!active) pendingPoseEditorOpenRef.current = false
  }, [active])
  React.useImperativeHandle(ref, () => ({ openPoseEditor, openCameraEditor, openLightingEditor }),
    [openPoseEditor, openCameraEditor, openLightingEditor])

  if (!active) return null
  return (
    <>
      <React.Suspense fallback={null}>
        <PoseEditorHost
          ref={setPoseEditorHandle}
          nodeId={id}
          baseImageUrl={basePoseImage}
          poseReferenceImages={poseReferenceImages}
          poseStickmanUrl={poseStickmanUrl}
          promptValue={prompt}
          onPromptSave={(next) => {
            savePosePrompt(id, next, setPrompt, updateNodeData)
          }}
          imageEditSize={imageEditSize}
          imageEditSizeOptions={imageEditResolutionOptions}
          onImageEditSizeChange={(next) => {
            savePoseImageEditSize(id, next, setImageEditSize, updateNodeData)
          }}
          canvasResizeSize={canvasResizeSize}
          onCanvasResizeSizeChange={(next) => {
            savePoseCanvasResizeSize(id, next, setCanvasResizeSize, updateNodeData)
          }}
          hasImages={hasImages}
          inlineDividerColor="var(--border)"
          updateNodeData={updateNodeData}
          onPoseSaved={handlePoseSaved}
        />
      </React.Suspense>
      <React.Suspense fallback={null}>
        <ImageViewEditorHost
          ref={imageViewEditorRef}
          baseImageUrl={basePoseImage}
          cameraControl={data.imageCameraControl}
          lightingRig={data.imageLightingRig}
          hasImages={hasImages}
          inlineDividerColor="var(--border)"
          onApply={handleApplyImageViewEdit}
        />
      </React.Suspense>
    </>
  )
})
