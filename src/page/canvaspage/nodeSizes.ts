// 计算节点展示外框，普通图片和视频按等面积排版，音频统一为 460×220。
import { selectedCanvasResult } from './canvasContent'
import { getTaskNodeCoreType, type TaskNodeCoreType } from './nodes/taskNodeSchema'
import { CANVAS_UPLOAD_MEDIA_SIZE, CANVAS_UPLOAD_PLACEHOLDER } from './import/canvasUploadPlaceholder'

type NodeSizeInput = {
  kind?: string | null
  coreType?: TaskNodeCoreType | null
  data?: Record<string, unknown>
  size?: { width?: unknown; height?: unknown }
  mediaProcessing?: boolean
}

export const NODE_HEADER_H = 28
export const TEXT_NODE_LIMITS = { minWidth: 280, minHeight: 180, maxWidth: 1240, maxHeight: 680 }
const TEXT_NODE_DEFAULT_SIZE = { defaultW: 460, defaultH: 360 }

// 文本允许手动调整，缺失宽高时采用共用默认外框。
export function getTextNodeSize(size?: NodeSizeInput['size']) {
  const clamp = (value: unknown, min: number, max: number, fallback: number) =>
    typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.max(min, Math.min(max, value)) : fallback
  return {
    w: clamp(size?.width, TEXT_NODE_LIMITS.minWidth, TEXT_NODE_LIMITS.maxWidth, TEXT_NODE_DEFAULT_SIZE.defaultW),
    h: clamp(size?.height, TEXT_NODE_LIMITS.minHeight, TEXT_NODE_LIMITS.maxHeight, TEXT_NODE_DEFAULT_SIZE.defaultH),
  }
}
const NODE_SIZE_PROFILES = {
  entity: { defaultW: 600, defaultH: 320 },
  text: TEXT_NODE_DEFAULT_SIZE,
  audio: { defaultW: 460, defaultH: 220 },
  // 已选结果缺少有效像素尺寸时保留原外框估算，不从协议布局推测素材尺寸。
  media: { defaultW: TEXT_NODE_DEFAULT_SIZE.defaultW, defaultH: 358 },
  small: { defaultW: 320, defaultH: 180 },
  default: { defaultW: 420, defaultH: 240 },
}

// 只使用图协议中当前结果的资源尺寸，不读取浏览器媒体元数据或生成参数。
function getNodeMediaSize(data: Record<string, unknown>): { width: number; height: number } | null {
  const selected = selectedCanvasResult(data)
  const width: unknown = selected?.width
  const height: unknown = selected?.height
  return typeof width === 'number' && Number.isFinite(width) && width > 0
    && typeof height === 'number' && Number.isFinite(height) && height > 0
    ? { width, height } : null
}

// 只读取显式上传占位的本地比例；不将其作为真实结果尺寸或用于生成节点。
function getUploadPlaceholderMediaSize(data?: Record<string, unknown>): { width: number; height: number } | null {
  if (data?.[CANVAS_UPLOAD_PLACEHOLDER] !== true) return null
  const size = data[CANVAS_UPLOAD_MEDIA_SIZE] as { width?: unknown; height?: unknown } | undefined
  const width = size?.width, height = size?.height
  return typeof width === 'number' && Number.isFinite(width) && width > 0
    && typeof height === 'number' && Number.isFinite(height) && height > 0
    ? { width, height } : null
}

// 只计算媒体内容，保留小数和原始比例。超长画面优先限制长边，标题与边框在外部另计。
function getMediaDisplaySize({ width, height }: { width: number; height: number }) {
  const scale = Math.min(460 / Math.sqrt(width * height), 720 / Math.max(width, height))
  return { w: width * scale, h: height * scale }
}

// 统一估算布局和组件外框。重新生成或失败时保留实测尺寸，图投影不读取协议尺寸作为测量值。
export function getNodeRenderMetrics(input: NodeSizeInput) {
  const kind = (input.kind || '').trim()
  const coreType = input.coreType ?? getTaskNodeCoreType(kind)
  const isMedia = coreType === 'image' || coreType === 'video'
  const processing = input.mediaProcessing ?? (!input.data?.generationError && (input.data?.status === 'queued' || input.data?.status === 'running'))
  const fixedMediaSize = isMedia && (processing || !input.data || !selectedCanvasResult(input.data))
  const profile = kind === 'entity' ? NODE_SIZE_PROFILES.entity
    : kind === 'reference' ? NODE_SIZE_PROFILES.small
    : coreType === 'audio' ? NODE_SIZE_PROFILES.audio
    : coreType === 'text' || fixedMediaSize ? NODE_SIZE_PROFILES.text
    : isMedia ? NODE_SIZE_PROFILES.media : NODE_SIZE_PROFILES.default
  const mediaSize = isMedia && input.data ? getNodeMediaSize(input.data) : null
  const uploadMediaSize = isMedia ? getUploadPlaceholderMediaSize(input.data) : null
  const sourceSize = uploadMediaSize ?? (fixedMediaSize ? null : mediaSize)
  const display = sourceSize && getMediaDisplaySize(sourceSize)
  // 有素材时取消外壳内边距，保留每侧 1px 边框。空节点仍保留每侧 4px 内边距。
  const flushMedia = isMedia && (!fixedMediaSize || !!uploadMediaSize || !!mediaSize)
  const inset = flushMedia ? 2 : 10
  const extraHeight = NODE_HEADER_H + inset
  const freeze = input.mediaProcessing !== undefined && isMedia
    && (processing || input.data?.generationError || input.data?.status === 'error')
  const { width, height } = input.size ?? {}
  const w = freeze && typeof width === 'number' && Number.isFinite(width) && width > inset
    ? width : display ? display.w + inset : profile.defaultW
  const h = freeze && typeof height === 'number' && Number.isFinite(height) && height > extraHeight
    ? height : display ? display.h + extraHeight : profile.defaultH
  return {
    w, h,
    ...(coreType === 'text' ? getTextNodeSize(input.size) : null),
    mediaHeight: isMedia ? h - extraHeight : null,
    flushMedia,
    mediaSize,
    fixedMediaSize,
    // 提交状态只在组件运行态中存在，外层必须允许内容自行改变宽高，避免旧样式锁住选中框。
    autoWidth: isMedia,
    autoHeight: isMedia || kind === 'entity',
  }
}

// 在 DOM 尚未测量时为落点和分组提供当前阶段的预计外框。
export function estimateNodeRenderSize(input: NodeSizeInput): { w: number; h: number } {
  const { w, h } = getNodeRenderMetrics(input)
  return { w, h }
}
