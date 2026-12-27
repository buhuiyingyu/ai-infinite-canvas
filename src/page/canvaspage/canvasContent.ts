// 按节点模板读取普通选中结果与 Entity 分类结果，不补写接口字段。
import type { AssetRegistrationFields } from '@/lib/assets/assetRegistrationFields'

export type CanvasParameters = {
  aspect_ratio?: string | null; resolution?: string | null; duration_seconds?: number | null; enable_audio?: boolean | null
  [key: string]: unknown
}
export type CanvasResult = {
  id: string; media_type: 'text' | 'image' | 'video' | 'audio'; text?: string | null
  asset_id?: string | null; name?: string | null; url?: string | null; http_url?: string | null
  thumbnail_url?: string | null; file_format?: string | null; width?: number | null; height?: number | null
  aspect_ratio?: string | null; resolution?: string | null; is_asset_registered?: boolean; isAssetRegistered?: boolean
  parameters?: CanvasParameters; [key: string]: unknown
  type?: 'main' | 'triple' | 'audio'
  description?: string | null
  function_type?: 'role' | 'character' | 'prop' | 'scene' | '' | null
  size?: number | null
  // 声明已确认的平铺字段供消费方读取，不增加运行时校验或改写返回值。
  duration_seconds?: number | null
  duration_milliseconds?: number | null
  enable_audio?: boolean | null
  has_audio?: boolean | null
  fps?: number | null
  url_expires_at?: string | null
}
export type CanvasContent = {
  selected_result_id: string | null
  results: CanvasResult[]
}
// Entity 展示沿用审核助手的双命名和空值兼容，不扩大普通结果导入校验的接受范围。
export type CanvasEntityImage = Pick<CanvasResult, 'type' | 'function_type' | 'url' | 'http_url' | 'thumbnail_url'> & AssetRegistrationFields

// 按服务端 type 读取唯一结果；描述与分类沿用主图、衍生图、音频的取值顺序，仅派生展示数据。
export function readCanvasEntity(data: Record<string, unknown>) {
  const { results } = data.content as CanvasContent
  const main = results.find(result => result.type === 'main')
  const triple = results.find(result => result.type === 'triple')
  const audio = results.find(result => result.type === 'audio')
  const ordered = [main, triple, audio]
  return { main, triple, audio,
    description: ordered.find(result => result?.description)?.description,
    function_type: ordered.find(result => result?.function_type)?.function_type }
}

// 图片结果按主图、衍生图顺序提供展示和审核；音频保留在原节点，不参与图片操作。
export function readCanvasEntityImages(data: Record<string, unknown>): CanvasResult[] {
  const { main, triple } = readCanvasEntity(data)
  return [main, triple].filter((result): result is CanvasResult => result !== undefined)
}

// 仅按服务端指定的主结果 ID 读取当前节点对应类型的结果。
export function selectedCanvasResult(data: Record<string, unknown>) {
  const content = data.content as CanvasContent | undefined
  if (!content?.selected_result_id || !Array.isArray(content.results)) return undefined
  return content.results.find(result => result.id === content.selected_result_id && result.media_type === data.kind)
}

