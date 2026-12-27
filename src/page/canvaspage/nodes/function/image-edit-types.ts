// 定义图片编辑器回调及本轮保存的浏览器定位上下文。
import type { CanvasNodeInsertion } from '../../canvasNodeFocus'
import type { Node } from '@xyflow/react'

export type ImageEditInsertion = CanvasNodeInsertion & { position: { x: number; y: number } }

export type UsePoseEditorOptions = {
  nodeId: string
  baseImageUrl: string
  poseReferenceImages?: string[]
  poseStickmanUrl?: string
  onPoseSaved?: (payload: {
    mode: 'pose' | 'depth' | 'size'
    poseStickmanUrl: string | null
    poseReferenceImages: string[]
    baseImageUrl: string
    maskUrl?: string | null
    prompt?: string
    imageEditSize?: string
    resizedNode?: Node
    insertion?: ImageEditInsertion
  }) => void
  promptValue?: string
  onPromptSave?: (next: string) => void
  imageEditSize: string
  imageEditSizeOptions: Array<{ value: string; label: string; disabled?: boolean }>
  onImageEditSizeChange?: (next: string) => void
  canvasResizeSize?: string
  onCanvasResizeSizeChange?: (next: string) => void
  hasImages: boolean
  inlineDividerColor: string
  updateNodeData: (id: string, patch: Record<string, unknown>) => void
}
