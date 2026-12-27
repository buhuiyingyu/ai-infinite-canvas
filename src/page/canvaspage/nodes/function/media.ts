// 从当前服务端结果或 Entity 主图读取可操作的 HTTP 地址。
import type { MediaTarget } from './types'
import { selectedCanvasResult, readCanvasEntity, type CanvasContent } from '../../canvasContent'

// 从选中结果或指定历史素材读取原名、地址和详情，显式传入空预览时不切回主结果。
export function resolveNodeMedia(data: Record<string, unknown>, preview?: MediaTarget | null): MediaTarget | null {
  if (preview === null) return null
  if (data.kind === 'entity') {
    const { main } = readCanvasEntity(data)
    return main?.http_url ? { url: main.http_url, kind: 'image', name: main.name ?? undefined } : null
  }
  if (preview) {
    // 视频历史入口只传所点视频的地址与原名，同一节点内精确匹配，不能借用当前主视频的格式。
    const content = data.content as CanvasContent
    const matches = content.results.filter(item => item.media_type === preview.kind
      && item.http_url === preview.url && (item.name ?? undefined) === preview.name)
    // 同地址同名的多个版本若格式冲突，保留所点链接供下载取名，避免任取第一项。
    const details = matches.every(item => item.file_format === matches[0].file_format) ? matches[0] : undefined
    return { ...preview, details }
  }
  const result = selectedCanvasResult(data)
  const kind = data.kind
  if (!result || (kind !== 'image' && kind !== 'video' && kind !== 'audio') || typeof result.http_url !== 'string' || !result.http_url.trim()) return null
  return { url: result.http_url, kind, name: typeof result.name === 'string' ? result.name : undefined, details: result }
}
