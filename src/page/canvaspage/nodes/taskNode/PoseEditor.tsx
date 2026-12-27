// 组合姿势、深度和尺寸编辑弹窗，同步节点参数并连接现有的保存流程。
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/AppButton'
import { DialogPanel as Modal } from '@/components/ui/dialog-panel'
import { InputField as NumberInput, SelectField as Select, TextareaField as Textarea } from '@/components/form-fields'
import { Hint as Tooltip } from '@/components/ui/hint'
import { ChoiceGroup as SegmentedControl } from '@/components/ChoiceGroup'
import React from 'react'
import { useImageDepthGenerate } from '../function/image-depth-generate'
import { POSE_CANVAS_SIZE, useContainedImageRect, useDepthFocusGuide, useLoadImageElement, useUploadCanvasAsset } from '../function/image-edit-canvas'
import { useExportResizedImage } from '../function/image-edit-resize'
import { useImageEditSave } from '../function/image-edit-save'
import type { UsePoseEditorOptions } from '../function/image-edit-types'
import { useDepthMask, usePoseCanvas } from './usePoseCanvases'
export { createDefaultPosePoints, type PosePoint } from './usePoseCanvases'
export { POSE_CANVAS_SIZE } from '../function/image-edit-canvas'

import { IconAdjustments } from '@tabler/icons-react'

import { toast } from '@/components/toast'
import {
  CANVAS_RESIZE_SIZE_OPTIONS,
  normalizeCanvasResizeSize,
  parseCanvasResizeSizeDimensions,
} from './imageEditSize'
import { isRemoteUrl } from './utils'

const EDIT_PANEL_HEIGHT = POSE_CANVAS_SIZE.height + 220

// 宽高输入沿用同一像素范围，清空时按原规则回到最小值。
function ResizeDimensionInput({ label, value, onChange }: {
  label: string
  value: number
  onChange: (value: number) => void
}) {
  return <NumberInput label={label} type="number" min={64} max={4096} step={1} value={value} onChange={event => {
    const next = Number(event.currentTarget.value)
    if (Number.isFinite(next)) onChange(Math.max(64, Math.min(4096, Math.trunc(next))))
  }} />
}

type PoseSourcePreviewProps = {
  editMode: 'pose' | 'depth' | 'size'
  poseReady: boolean
  activeBaseImageUrl: string
  inlineDividerColor: string
  mask: Pick<ReturnType<typeof useDepthMask>, 'maskCanvasRef' | 'maskDirty' | 'maskDrawing' | 'mouseEvents' | 'clearMask'>
}

// 各模式共用左侧原图预览，仅深度模式挂载圈选画布和清除按钮。
function PoseSourcePreview({ editMode, poseReady, activeBaseImageUrl, inlineDividerColor, mask }: PoseSourcePreviewProps) {
  const maskEnabled = editMode === 'depth'
  return (
    <div className="flex flex-col gap-2" style={{height: EDIT_PANEL_HEIGHT}}>
      <div className="flex flex-wrap gap-2 items-center">
        <span className="text-sm font-semibold">{maskEnabled ? '原图圈选（可选）' : '原图预览'}</span>
        <Badge variant="outline">{editMode === 'size' ? '仅用于观察原图' : editMode === 'pose' ? '姿势模式不支持圈选' : '仅修改圈选区域'}</Badge>
      </div>
      <div className="relative rounded-lg overflow-hidden bg-muted" style={{width: POSE_CANVAS_SIZE.width, height: POSE_CANVAS_SIZE.height, border: `1px solid ${inlineDividerColor}`}}>
        {poseReady ? (
          <img src={activeBaseImageUrl} alt="基础图片" className="w-full h-full object-contain pointer-events-none absolute inset-0" />
        ) : (
          <span className="text-xs text-muted-foreground p-3">未找到在线主图，请先上传到可访问的地址</span>
        )}
        {maskEnabled ? (
          <canvas ref={mask.maskCanvasRef} width={POSE_CANVAS_SIZE.width} height={POSE_CANVAS_SIZE.height}
            {...mask.mouseEvents} className="absolute inset-0 z-[2] pointer-events-auto" style={{cursor: mask.maskDrawing ? 'crosshair' : 'cell'}} />
        ) : null}
      </div>
      {maskEnabled ? (
        <div className="flex flex-wrap items-center gap-1.5">
          <Button variant="ghost" size="xs" onClick={mask.clearMask} disabled={!mask.maskDirty}>清除圈选</Button>
        </div>
      ) : editMode === 'pose' ? (
        <span className="text-xs text-muted-foreground">姿势调整只会提交火柴人参考和提示词，不会提交局部涂抹区域。</span>
      ) : (
        <span className="text-xs text-muted-foreground">导出时会按目标比例居中裁切，完整填满画面，不再补黑边。</span>
      )}
    </div>
  )
}

// 管理姿势、深度和尺寸编辑弹窗，按当前模式绘制预览并交给对应的保存流程。
export function usePoseEditor(options: UsePoseEditorOptions) {
  const [open, setOpen] = React.useState(false)
  const [activeBaseImageUrl, setActiveBaseImageUrl] = React.useState(() => options.baseImageUrl || '')
  const [uploading, setUploading] = React.useState(false)
  const [promptInput, setPromptInput] = React.useState(() => options.promptValue || '')
  const [editMode, setEditMode] = React.useState<'pose' | 'depth' | 'size'>('pose')
  const [depthPrompt, setDepthPrompt] = React.useState('')
  const [depthLoading, setDepthLoading] = React.useState(false)
  const [depthError, setDepthError] = React.useState<string | null>(null)
  const [selectedImageEditSize, setSelectedImageEditSize] = React.useState(() => options.imageEditSize)
  const resize = React.useMemo(() => {
    const normalized = normalizeCanvasResizeSize(options.canvasResizeSize)
    const preset = CANVAS_RESIZE_SIZE_OPTIONS.some(item => item.value === normalized) ? normalized : '__custom__'
    const dimensions = parseCanvasResizeSizeDimensions(normalized) || { width: 1280, height: 720 }
    return { preset, ...dimensions }
  }, [options.canvasResizeSize])
  const [selectedCanvasResizePreset, setSelectedCanvasResizePreset] = React.useState(resize.preset)
  const [customResizeWidth, setCustomResizeWidth] = React.useState(resize.width)
  const [customResizeHeight, setCustomResizeHeight] = React.useState(resize.height)

  const poseReady = React.useMemo(() => isRemoteUrl(activeBaseImageUrl), [activeBaseImageUrl])
  const maskEnabled = editMode === 'depth'
  const { canvasRef, draggingIndex, resetPose, mouseEvents } = usePoseCanvas(open && editMode === 'pose')
  const mask = useDepthMask(open, maskEnabled)
  const { maskCanvasRef, maskDirty, resetMaskFlags } = mask

  // 打开时同步节点参数，也用于弹窗内节点提示词或尺寸发生变化的情况。
  const resetEditorInputs = React.useCallback(() => {
    setPromptInput(options.promptValue || '')
    setSelectedImageEditSize(options.imageEditSize)
    setSelectedCanvasResizePreset(resize.preset)
    setCustomResizeWidth(resize.width)
    setCustomResizeHeight(resize.height)
    resetMaskFlags()
    setDepthError(null)
  }, [options.promptValue, options.imageEditSize, resize, resetMaskFlags])

  // 每次主动打开都重置姿势和深度草稿，即使弹窗已经打开也能切换底图。
  const openEditor = React.useCallback((baseImageUrl?: string) => {
    if (!options.hasImages) {
      toast('请先上传或生成图片', 'warning')
      return
    }
    setActiveBaseImageUrl((baseImageUrl || options.baseImageUrl || '').trim())
    resetPose()
    setDepthPrompt('')
    if (open) resetEditorInputs()
    setOpen(true)
  }, [open, options.baseImageUrl, options.hasImages, resetEditorInputs, resetPose])

  // 首帧显示前应用最新参数，避免重新打开时短暂显示上次的自定义尺寸。
  React.useLayoutEffect(() => {
    if (!open) return
    resetEditorInputs()
    setDepthPrompt(prev => prev || options.promptValue || '')
  }, [open, resetEditorInputs, options.promptValue])

  // 切回深度模式才补入空草稿，打开和节点参数更新时由上方同步逻辑处理。
  const changeEditMode = (value: string) => {
    if (value === 'depth' && editMode !== 'depth') setDepthPrompt(prev => prev || options.promptValue || '')
    setEditMode(value as 'pose' | 'depth' | 'size')
  }

  const selectedSizeDimensions = React.useMemo(() => {
    const resizeValue = selectedCanvasResizePreset === '__custom__'
      ? `${Math.max(64, Math.trunc(customResizeWidth || 0))}x${Math.max(64, Math.trunc(customResizeHeight || 0))}`
      : selectedCanvasResizePreset
    const parsed = parseCanvasResizeSizeDimensions(resizeValue)
    if (!parsed) {
      return { width: 1280, height: 720, label: '1280x720' }
    }
    return {
      width: parsed.width,
      height: parsed.height,
      label: `${parsed.width}x${parsed.height}`,
    }
  }, [customResizeHeight, customResizeWidth, selectedCanvasResizePreset])

  const loadImageElement = useLoadImageElement()

  const uploadCanvasAsset = useUploadCanvasAsset()

  const getContainedImageRect = useContainedImageRect()

  const createDepthFocusGuideUrl = useDepthFocusGuide({ maskCanvasRef, maskEnabled, maskDirty, loadImageElement, activeBaseImageUrl, getContainedImageRect, uploadCanvasAsset })

  const exportResizedImage = useExportResizedImage({ activeBaseImageUrl, loadImageElement, selectedSizeDimensions })

  const handleApply = useImageEditSave({ canvasRef, editMode, activeBaseImageUrl, setUploading, depthPrompt, promptInput, options, selectedSizeDimensions, exportResizedImage, setOpen, selectedImageEditSize, uploadCanvasAsset, maskEnabled, maskDirty, createDepthFocusGuideUrl })

  const handleGenerateDepth = useImageDepthGenerate({ activeBaseImageUrl, setDepthLoading, setDepthError, options, setDepthPrompt })

  const modal = open ? (
    <Modal open={open} onOpenChange={(open) => { if (!open) setOpen(false) }} title={(
        <div className="flex gap-2.5 items-center justify-between flex-nowrap"><span className="text-base font-bold">编辑模式
          </span><SegmentedControl value={editMode} onValueChange={changeEditMode} options={[
              { value: 'pose', label: '姿势调整' },
              { value: 'depth', label: '深度调整' },
              { value: 'size', label: '尺寸调整' },
            ]} /></div>
      )} className="pose-editor__modal sm:max-w-5xl"><div className="flex flex-col gap-3"><span className="text-xs text-muted-foreground">{editMode === 'pose'
            ? '使用方法：拖动火柴人指定新的动作参考，再补充提示词。姿势模式只使用火柴人参考，不支持局部圈选。'
            : editMode === 'depth'
              ? '使用方法：先在原图上圈出需要修改的区域，再编辑深度描述 JSON。圈选会转成高亮引导图，模型只应修改该区域。'
              : '使用方法：选择目标尺寸后，本地按目标比例居中裁切导出新图，不加黑边，不调用任何生图接口。'}</span><div className="flex flex-wrap items-start gap-4 [&>*]:flex-1 [&>*]:min-w-0">
              <PoseSourcePreview editMode={editMode} poseReady={poseReady} activeBaseImageUrl={activeBaseImageUrl}
                inlineDividerColor={options.inlineDividerColor} mask={mask} />
              <div className="flex flex-col gap-2" style={{height: EDIT_PANEL_HEIGHT}}>{editMode === 'pose' ? (
                <>
                  <div className="flex flex-col gap-2"><div className="flex flex-wrap gap-2 items-center"><span className="text-sm font-semibold">火柴人参考（必选）
                      </span><Badge variant="secondary">必选
                      </Badge></div><canvas ref={canvasRef} width={POSE_CANVAS_SIZE.width} height={POSE_CANVAS_SIZE.height} {...mouseEvents} className="rounded-lg bg-muted" style={{width: POSE_CANVAS_SIZE.width, height: POSE_CANVAS_SIZE.height, border: `1px solid ${options.inlineDividerColor}`, cursor: draggingIndex !== null ? 'grabbing' : 'grab'}} /><Textarea label="补充提示词" placeholder="示例：保持原衣着，只调整手部动作；光影延续原图" rows={2} value={promptInput} onChange={(e) => setPromptInput(e.currentTarget.value)} /></div>
                  <div className="flex-1" />
                  <div className="flex flex-wrap items-center gap-1.5"><Button variant="ghost" size="xs" onClick={resetPose}>重置火柴人
                    </Button><Tooltip content={"保存火柴人参考和提示词，并原位更新当前镜头"}><Button size="xs" onClick={handleApply} loading={uploading}>{<IconAdjustments size={14} />}保存并生成
                      </Button></Tooltip></div>
                </>
              ) : editMode === 'depth' ? (
                <>
                  <div className="flex flex-col gap-2"><span className="text-sm font-semibold">深度描述（JSON，可编辑）
                    </span><span className="text-xs text-foreground">先生成 JSON，再按需要修改内容；保存后会把最后一张参考图作为局部编辑区域引导。
                    </span><div className="flex flex-wrap items-center gap-1.5"><Button size="xs" variant="secondary" loading={depthLoading} onClick={handleGenerateDepth}>生成深度描述
                      </Button>{depthError && (
                        <span className="text-xs text-destructive">{depthError}</span>
                      )}</div><Textarea label="JSON 内容" placeholder="点击“生成深度描述”后在此编辑" rows={4} value={depthPrompt} onChange={(e) => setDepthPrompt(e.currentTarget.value)} /></div>
                  <div className="flex-1" />
                  <div className="flex flex-wrap items-center gap-1.5"><Tooltip content={"保存局部编辑引导和深度描述，并原位更新当前镜头"}><Button size="xs" onClick={handleApply} loading={uploading}>{<IconAdjustments size={14} />}保存并生成
                      </Button></Tooltip></div>
                </>
              ) : (
                <>
                  <div className="flex flex-col gap-2"><span className="text-sm font-semibold">尺寸调整
                    </span><span className="text-xs text-foreground">直接用 Canvas 按目标比例裁切导出，不调用任何生图接口。
                    </span><Select label="输出尺寸" value={selectedCanvasResizePreset} onValueChange={(value) => {
                        if (typeof value !== 'string' || !value.trim()) return
                        setSelectedCanvasResizePreset(value)
                        if (value !== '__custom__') {
                          const parsed = parseCanvasResizeSizeDimensions(value)
                          if (parsed) {
                            setCustomResizeWidth(parsed.width)
                            setCustomResizeHeight(parsed.height)
                          }
                        }
                      }} options={[
                        ...CANVAS_RESIZE_SIZE_OPTIONS.map((item) => ({
                          value: item.value,
                          label: item.label,
                        })),
                        { value: '__custom__', label: '自定义尺寸' },
                      ]} />{selectedCanvasResizePreset === '__custom__' ? (
                      <div className="flex flex-wrap items-center gap-3 [&>*]:flex-1 [&>*]:min-w-0">
                        <ResizeDimensionInput label="宽度" value={customResizeWidth} onChange={setCustomResizeWidth} />
                        <ResizeDimensionInput label="高度" value={customResizeHeight} onChange={setCustomResizeHeight} />
                      </div>
                    ) : null}<div className="rounded-lg bg-muted flex items-center justify-center overflow-hidden" style={{width: POSE_CANVAS_SIZE.width, height: POSE_CANVAS_SIZE.height, border: `1px solid ${options.inlineDividerColor}`}}>{poseReady ? (
                        <div className="w-[88%] bg-muted rounded-lg overflow-hidden shadow-sm" style={{aspectRatio: `${selectedSizeDimensions.width} / ${selectedSizeDimensions.height}`}}><img src={activeBaseImageUrl} alt={selectedSizeDimensions.label} className="w-full h-full object-cover block" /></div>
                      ) : (
                        <span className="text-xs text-muted-foreground">未找到在线主图
                        </span>
                      )}</div></div>
                  <div className="flex-1" />
                  <div className="flex flex-wrap items-center gap-1.5"><Tooltip content={"仅导出当前尺寸新图，不调用任何生图接口"}><Button size="xs" onClick={handleApply} loading={uploading}>{<IconAdjustments size={14} />}保存新图
                      </Button></Tooltip></div>
                </>
              )}</div></div><span className="text-xs text-muted-foreground" style={{whiteSpace: 'normal'}}>{editMode === 'pose'
            ? '效果：火柴人姿势和补充提示词会引导模型重排人物动作，不支持局部圈选。'
            : editMode === 'depth'
              ? '效果：最后一张参考图会作为局部编辑区域引导图，模型必须保留整张原图，只允许修改高亮区域。'
              : '尺寸调整只做本地导出与上传，不触发远端图像编辑任务。'}</span></div></Modal>
  ) : null

  return {
    open: openEditor,
    modal,
    poseReady,
    setOpen,
  }
}
