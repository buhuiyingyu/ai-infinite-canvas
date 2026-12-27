// 协调画布节点副本、图片和完整工作流的粘贴入口及其处理优先级。
import { useUIStore } from '@/stores/uiStore'
import { isTextInputElement } from '@/lib/isTextInputElement'
import { captureCanvasInteraction, type CanvasNodeInsertion } from '../../canvasNodeFocus'
import { canvasPasteScreenPoint } from '../../canvasViewport'
import type { ClipboardEvent } from 'react'
import type { ReactFlowInstance } from '@xyflow/react'
import { toast } from '@/components/toast'
import { CANVAS_MEDIA_UPLOAD_POLICY } from '@/lib/assets/mediaUploadPolicies'
import { importCanvasMediaFiles } from '../../import/canvasMediaImport'
import { extractCanvasGraph, type CanvasImportData } from '../../utils/serialization'

type Point = { x: number; y: number }
type PasteWindow = Window & {
  __tcLastImagePasteAt?: number
  __tcLastWorkflowPasteAt?: number
  __tcPasteNodesAtPointer?: () => void
}

type CanvasPasteOptions = {
  viewOnly: boolean
  isImageFile: (file: File) => boolean
  getFlowPoint: () => Point
  importImagesFromFiles: (files: File[], position: Point) => Promise<void>
  importWorkflow: (data: CanvasImportData, position: Point, context?: CanvasNodeInsertion) => void
}

// 先让原生 paste 事件处理图片或工作流，再决定是否粘贴内部节点副本。
export function handlePasteShortcut(event: KeyboardEvent, mod: boolean, isTextInput: boolean): void {
  // Shift+V 是独立的工作流导入入口，不能同时安排内部节点副本粘贴。
  if (mod && !event.shiftKey && event.key.toLowerCase() === 'v' && !isTextInput) {
    const downAt = Date.now()
    window.setTimeout(() => {
      const { __tcLastImagePasteAt: imageAt, __tcLastWorkflowPasteAt: workflowAt, __tcPasteNodesAtPointer: pasteNodes } = window as PasteWindow
      if (typeof imageAt === 'number' && imageAt >= downAt && imageAt - downAt < 800) return
      if (typeof workflowAt === 'number' && workflowAt >= downAt && workflowAt - downAt < 800) return
      pasteNodes?.()
    }, 0)
  }
}

// 可编辑画布才从系统剪贴板读取完整工作流；无效内容维持原有错误提示。
export function handleImportWorkflowShortcut(
  event: KeyboardEvent,
  mod: boolean,
  isTextInput: boolean,
  viewOnly: boolean,
  importWorkflow: (data: CanvasImportData | null | undefined, position?: Point, context?: CanvasNodeInsertion) => void,
): void {
  if (mod && event.shiftKey && event.key.toLowerCase() === 'v' && !isTextInput && !viewOnly) {
    event.preventDefault()
    const started = useUIStore.getState()
    const interactionVersion = captureCanvasInteraction()
    navigator.clipboard.readText().then(text => {
      const current = useUIStore.getState()
      if (current.viewOnly || current.currentProject?.id !== started.currentProject?.id || current.currentFlow.id !== started.currentFlow.id) return
      try {
        const data = JSON.parse(text) as CanvasImportData
        const extracted = extractCanvasGraph(data)
        if (extracted?.nodes.length) importWorkflow(data, undefined, { interactionVersion })
        else alert('剪贴板中的内容不是有效的工作流格式')
      } catch (err) {
        alert('解析剪贴板 JSON 失败: ' + (err as Error).message)
      }
    }).catch(() => {
      alert('无法读取剪贴板内容')
    })
  }
}

// 按当前视口换算鼠标落点，禁用网格吸附以对齐节点副本左上角。
export function pasteNodesAtPointer(
  screen: Point,
  reactFlow: ReactFlowInstance,
  pasteFromClipboardAt: (position: Point) => void,
  viewOnly: boolean,
): void {
  if (viewOnly) return
  pasteFromClipboardAt(reactFlow.screenToFlowPosition(canvasPasteScreenPoint(screen), { snapToGrid: false }))
}

// 同步读取剪贴板并阻止内部副本粘贴。混合内容等图片预检结束再一并落图，不等待实际上传。
export function handleCanvasPaste(event: ClipboardEvent<HTMLDivElement>, options: CanvasPasteOptions): void {
  if (options.viewOnly) return
  // 文本编辑器保留原生粘贴，不导入画布节点或媒体。
  if (isTextInputElement(event.target) || isTextInputElement(document.activeElement)) return
  const filesFromClipboard: File[] = []
  const items = Array.from(event.clipboardData?.items || [])
  for (const item of items) {
    if (item.kind !== 'file') continue
    const file = item.getAsFile()
    if (file && options.isImageFile(file)) filesFromClipboard.push(file)
  }
  const position = options.getFlowPoint()
  let workflow: CanvasImportData | undefined
  const text = event.clipboardData?.getData('text/plain')?.trim()
  if (text) {
    try {
      const data = JSON.parse(text) as CanvasImportData
      if (extractCanvasGraph(data)?.nodes.length) workflow = data
    } catch {
      if (!filesFromClipboard.length && (text.startsWith('{') || text.startsWith('['))) {
        toast('剪贴板不是有效的工作流 JSON', 'error')
      }
    }
  }
  if (!filesFromClipboard.length && !workflow) return
  event.preventDefault()
  event.stopPropagation()
  const pasteWindow = window as PasteWindow
  if (filesFromClipboard.length) pasteWindow.__tcLastImagePasteAt = Date.now()
  if (!workflow) {
    void options.importImagesFromFiles(filesFromClipboard, position)
    return
  }
  pasteWindow.__tcLastWorkflowPasteAt = Date.now()
  // 两种内容沿用各自的校验和历史，工作流导入失败不能阻断图片上传。
  const insertWorkflow = (context?: CanvasNodeInsertion) => {
    try {
      options.importWorkflow(workflow, position, context)
      toast('已导入工作流', 'success')
    } catch {
      toast('剪贴板不是有效的工作流 JSON', 'error')
    }
  }
  if (!filesFromClipboard.length) { insertWorkflow(); return }
  const ui = useUIStore.getState()
  void importCanvasMediaFiles(filesFromClipboard, {
    position, placement: { mode: 'exact' }, policy: CANVAS_MEDIA_UPLOAD_POLICY, beforePlace: insertWorkflow,
    context: { project_id: ui.currentProject?.id || undefined, canvas_id: ui.currentFlow.id || undefined, canvas_name: ui.currentFlow.name },
  })
}
