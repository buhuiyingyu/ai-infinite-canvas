// 定义媒体预览的浏览器运行态；详情直接读取当前结果，不推断或回写节点字段。
import type { CanvasResult } from '@/page/canvaspage/canvasContent'

export type PreviewDetails = Pick<CanvasResult,
  'width' | 'height' | 'file_format' | 'aspect_ratio' | 'resolution' |
  'duration_milliseconds'>

export type MediaPreview = {
  url: string
  kind: 'image' | 'video' | 'audio'
  // 素材结果的原名，供下载、无障碍名称和视频剪辑使用。
  name?: string
  details?: PreviewDetails
}

// 只展示结果明确提供的属性；时长仅读取 duration_milliseconds，不读旧字段或生成意图时长。
export function getPreviewFacts(details?: PreviewDetails): Array<[string, string]> {
  if (!details) return []
  const facts: Array<[string, string]> = []
  if (typeof details.width === 'number' && details.width > 0 && typeof details.height === 'number' && details.height > 0) {
    facts.push(['尺寸', `${details.width} × ${details.height} px`])
  }
  if (details.file_format?.trim()) facts.push(['格式', details.file_format])
  // 上传与生成结果共用实际毫秒时长，只在展示时换算为秒。
  if (typeof details.duration_milliseconds === 'number' && Number.isFinite(details.duration_milliseconds) && details.duration_milliseconds >= 0) {
    facts.push(['实际时长', `${details.duration_milliseconds / 1000} 秒`])
  }
  return facts
}
