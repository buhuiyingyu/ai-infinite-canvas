// 协调画布文件选择、剪贴板和外部拖入，复用现有上传、模板及工作流入口。
import { useCallback, useEffect, useRef, type ClipboardEvent, type RefObject, type ChangeEvent, type DragEvent } from 'react'
import { useReactFlow } from '@xyflow/react'
import { captureCanvasInteraction } from './canvasNodeFocus'
import { CANVAS_MEDIA_UPLOAD_POLICY } from '@/lib/assets/mediaUploadPolicies'
import { canvasCenter, canvasPasteScreenPoint } from './canvasViewport'
import { handleCanvasPaste, pasteNodesAtPointer } from './nodes/function/paste'
import { useRFStore } from '@/stores/canvasStore'
import { toast } from '@/components/toast'
import { useUIStore } from '@/stores/uiStore'
import { importCanvasMediaFiles } from './import/canvasMediaImport'
import { getAideaonImageDragPayload } from './dnd/setAideaonImageDragData'

type CanvasFocusWindow = Window & {
  __tcPasteNodesAtPointer?: () => void
}

// 只接收系统剪贴板中声明为图片的文件。
const isImageFile = (file: File) => Boolean(file?.type?.startsWith('image/'))

// 拖放和粘贴共享屏幕落点，文件选择器则保留打开时的画布中心。
export function useCanvasMediaInput(
  lastPointerScreenRef: RefObject<{ x: number; y: number } | null>,
  cancelConnection: () => void,
) {
  const rf = useReactFlow()
  const viewOnly = useUIStore(s => s.viewOnly)
  const pasteFromClipboardAt = useRFStore(s => s.pasteFromClipboardAt)
  const importWorkflow = useRFStore(s => s.importWorkflow)
  const addNode = useRFStore(s => s.addNode)
  const mediaUploadInputRef = useRef<HTMLInputElement | null>(null)
  const pendingMediaUploadPositionRef = useRef<{ x: number; y: number } | null>(null)

  // 让全局粘贴快捷键使用画布记录的最后鼠标位置；卸载时移除当前画布的入口。
  useEffect(() => {
    const canvasWindow = window as CanvasFocusWindow
    // 注册当前画布的节点粘贴入口，坐标读取仍使用最新鼠标位置。
    const pasteNodes = () => {
      const screen = canvasPasteScreenPoint(lastPointerScreenRef.current)
      pasteNodesAtPointer(screen, rf, pasteFromClipboardAt, useUIStore.getState().viewOnly)
    }
    canvasWindow.__tcPasteNodesAtPointer = pasteNodes
    return () => {
      if (canvasWindow.__tcPasteNodesAtPointer === pasteNodes) {
        delete canvasWindow.__tcPasteNodesAtPointer
      }
    }
  }, [pasteFromClipboardAt, rf])

  // 所有本地媒体统一整批预检和上传，画布仅写入服务端最终地址。
  const importMediaFromFiles = useCallback(async (files: File[], basePosFlow?: { x: number; y: number }, centered = false, interactionVersion?: number) => {
    if (viewOnly) return
    const ui = useUIStore.getState()
    await importCanvasMediaFiles(files, {
      position: basePosFlow ?? canvasCenter({ w: 0, h: 0 }),
      interactionVersion,
      placement: { mode: centered || !basePosFlow ? 'auto' : 'exact' }, centered: centered || !basePosFlow,
      policy: CANVAS_MEDIA_UPLOAD_POLICY,
      context: { project_id: ui.currentProject?.id || undefined, canvas_id: ui.currentFlow.id || undefined, canvas_name: ui.currentFlow.name },
    })
  }, [viewOnly])

  // 拖拽视频帧先转为文件上传，统一采用 is_canva 结果节点，避免按 URL 拼造素材节点。
  const importImageNodeFromDraggedFrame = useCallback(async (
    payload: { url?: string; remoteUrl?: string | null; time?: number },
    posFlow: { x: number; y: number },
  ) => {
    if (viewOnly) return
    const remoteUrl = typeof payload?.remoteUrl === 'string' ? payload.remoteUrl.trim() : ''
    const srcUrl = typeof payload?.url === 'string' ? payload.url.trim() : ''
    const preferred = remoteUrl || srcUrl
    if (!preferred) return
    const started = useUIStore.getState()
    const interactionVersion = captureCanvasInteraction()

    let blob: Blob
    try {
      const res = await fetch(preferred)
      if (!res.ok) {
        toast('读取帧图片失败，请稍后重试', 'error')
        return
      }
      blob = await res.blob()
    } catch (error) {
      console.error('Failed to fetch dragged frame:', error)
      toast('读取帧图片失败，请稍后重试', 'error')
      return
    }

    const current = useUIStore.getState()
    if (current.viewOnly || current.currentProject?.id !== started.currentProject?.id || current.currentFlow.id !== started.currentFlow.id) return

    const time = typeof payload?.time === 'number' && Number.isFinite(payload.time) ? payload.time : null
    const ms = Math.max(0, Math.round((time ?? 0) * 1000))
    const mime = blob.type.split(';')[0].trim().toLowerCase()
    const ext = CANVAS_MEDIA_UPLOAD_POLICY.rules.image!.formats.find(format => format.mimeTypes.includes(mime))?.extensions[0]
    if (!ext) { toast('无法确认帧图片格式，已停止上传', 'error'); return }
    const fileName = `frame-${ms || Date.now()}.${ext}`
    const file = new File([blob], fileName, { type: mime })

    await importMediaFromFiles([file], posFlow, false, interactionVersion)
  }, [importMediaFromFiles, viewOnly])

  // 依据拖动数据提示复制或移动操作。
  const onDragOver = useCallback((evt: DragEvent) => {
    evt.preventDefault()
    const types = Array.from(evt.dataTransfer.types || [])
    const hasFiles = types.includes('Files')
    const hasAideaonImage = types.includes('application/aideaon-image-url') || types.includes('application/aideaon-frame-sample')
    evt.dataTransfer.dropEffect = (hasFiles || hasAideaonImage) ? 'copy' : 'move'
  }, [])

  // 文件拖入统一上传；现有远程素材直接引用，禁止本地地址绕过托管写成成功节点。
  // 处理素材或模板拖入，并清除可能遗留的连线手势。
  const onDrop = useCallback(async (evt: DragEvent) => {
    evt.preventDefault()
    // 外部拖入也会触发松手，先取消旧连线手势，避免误提交。
    cancelConnection()
    const tplName = evt.dataTransfer.getData('application/aideaon-template')
    const rfdata = evt.dataTransfer.getData('application/reactflow')
    const flowRef = evt.dataTransfer.getData('application/aideaon-flow')
    const aideaonImageUrl = evt.dataTransfer.getData('application/aideaon-image-url')
    const aideaonFrameSample = evt.dataTransfer.getData('application/aideaon-frame-sample')
    const pos = rf.screenToFlowPosition({ x: evt.clientX, y: evt.clientY }, { snapToGrid: false })
    const files = Array.from(evt.dataTransfer.files || [])
    if (files.length) {
      void importMediaFromFiles(files, pos)
      return
    }
    if (aideaonFrameSample) {
      try {
        const payload = JSON.parse(aideaonFrameSample) as { url?: string; remoteUrl?: string | null; time?: number }
        void importImageNodeFromDraggedFrame(payload, pos)
        return
      } catch {
        // 帧数据无法解析时继续检查其余拖放类型。
      }
    }
    if (aideaonImageUrl) {
      const payload = getAideaonImageDragPayload(evt.dataTransfer)
      const trimmed = typeof payload?.url === 'string' ? payload.url.trim() : ''
      if (trimmed) {
        void importImageNodeFromDraggedFrame({ url: trimmed, remoteUrl: null }, pos)
        return
      }
    }
    if (tplName) {
      const started = useUIStore.getState()
      const interactionVersion = captureCanvasInteraction()
      const { applyTemplateAt } = await import('@/page/canvaspage/flows/templates')
      const current = useUIStore.getState()
      if (current.viewOnly || current.currentProject?.id !== started.currentProject?.id || current.currentFlow.id !== started.currentFlow.id) return
      applyTemplateAt(tplName, pos, { interactionVersion })
      return
    }
    if (flowRef) {
      try {
        JSON.parse(flowRef) as { id: string; name: string }
        toast('子流程任务节点已移除，请改用文本/图片/视频节点组合表达流程', 'warning')
      } catch {
        toast('子流程数据无效，无法导入', 'error')
      }
      return
    }
    if (rfdata) {
      try {
        const data = JSON.parse(rfdata) as { type: string; label?: string; kind?: string }
        if (data.type !== 'taskNode' || !data.kind) throw new Error('拖入的节点类型无效')
        // 拖拽创建也复用模板入口，不能绕过空白节点结构直接拼 React Flow 数据。
        addNode('taskNode', data.label, { kind: data.kind, position: pos })
      } catch (error) {
        toast(error instanceof Error ? error.message : '创建节点失败', 'error')
      }
    }
  }, [addNode, cancelConnection, importImageNodeFromDraggedFrame, importMediaFromFiles, rf])

  // 打开选择器前冻结目标位置，避免等待期间的视角变化影响上传落点。
  const onUpload = () => {
    pendingMediaUploadPositionRef.current = canvasCenter({ w: 0, h: 0 })
    mediaUploadInputRef.current?.click()
  }

  // 读出用户选择后重置 input，允许再次选择相同文件。
  const onFilesSelected = (e: ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.currentTarget.files || [])
    e.currentTarget.value = ''
    if (!picked.length) return
    const pos = pendingMediaUploadPositionRef.current ?? undefined
    pendingMediaUploadPositionRef.current = null
    void importMediaFromFiles(picked, pos, true)
  }

  // 剪贴板解析沿用图片、工作流和内部副本的原有优先级。
  const onPaste = (event: ClipboardEvent<HTMLDivElement>) => handleCanvasPaste(event, {
    viewOnly,
    isImageFile,
    getFlowPoint: () => rf.screenToFlowPosition(canvasPasteScreenPoint(lastPointerScreenRef.current), { snapToGrid: false }),
    importImagesFromFiles: importMediaFromFiles,
    importWorkflow,
  })

  return { onDragOver, onDrop, onPaste, mediaUploadInputRef, onFilesSelected, onUpload }
}
