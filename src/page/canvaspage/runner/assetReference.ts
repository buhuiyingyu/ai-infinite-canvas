// 整理生成任务的参考素材标识、名称和别名绑定，不构造节点结果。
import type { UploadedReferenceSheet } from './referenceSheet'
import { requireReferenceNodeId } from '../canvasReferenceId'

// 将上传的参考板标签映射到请求与日志使用的条目 ID，保留源图顺序和可选说明。
export function buildReferenceSheetMeta(sheet: UploadedReferenceSheet) {
  return {
    kind: 'collage',
    url: sheet.url,
    sourceUrls: sheet.sourceUrls,
    entries: sheet.entries.map((entry) => ({
      id: entry.label,
      sourceUrl: entry.sourceUrl,
      ...(entry.assetId ? { assetId: entry.assetId } : null),
      ...(entry.note ? { note: entry.note } : null),
    })),
  }
}

export type NamedReferenceEntry = {
  url: string
  label: string
  assetId?: string | null
  note?: string | null
}

export type ReferenceAliasSlotBinding = {
  slot: string
  alias: string
}

export type RuntimeReferenceAssetInput = {
  assetId?: string | null
  assetRefId: string
  url: string
  role?: string | null
  note?: string | null
  name?: string | null
}

// 只接受去掉首尾空白的 HTTP(S) 地址，其他值沿用空字符串表示忽略。
export function readRemoteUrl(value: unknown): string {
  if (typeof value !== 'string') return ''
  const trimmed = value.trim()
  return /^https?:\/\//i.test(trimmed) ? trimmed : ''
}

// 按首次出现的顺序收集不同的远程地址，上限向零取整，非有限值或非正数返回空列表。
export function uniqueRemoteUrls(items: readonly unknown[], limit: number): string[] {
  const maxItems = Number.isFinite(limit) ? Math.max(0, Math.trunc(limit)) : 0
  if (maxItems === 0) return []
  const out: string[] = []
  const seen = new Set<string>()
  for (const item of items) {
    const normalized = readRemoteUrl(item)
    if (!normalized || seen.has(normalized)) continue
    seen.add(normalized)
    out.push(normalized)
    if (out.length >= maxItems) break
  }
  return out
}

// 画布来源使用节点标记。纯编辑引导图没有画布来源，拼图只按位置标注，不从文件名构造身份。
export function buildNamedReferenceEntries(input: {
  assetInputs?: unknown
  referenceImages: string[]
  fallbackPrefix: string
  limit: number
}): NamedReferenceEntry[] {
  const out: NamedReferenceEntry[] = []
  const seen = new Set<string>()
  const assetInputByUrl = indexReferenceAssetInputs(input.assetInputs)

  for (let index = 0; index < input.referenceImages.length; index += 1) {
    const url = String(input.referenceImages[index] || '').trim()
    if (!url || seen.has(url)) continue
    seen.add(url)
    const matched = assetInputByUrl.get(url) || null
    const label = matched ? matched.assetRefId : `${input.fallbackPrefix}_${index + 1}`
    out.push({
      url,
      label,
      ...(matched?.assetId ? { assetId: matched.assetId } : null),
      ...(matched?.note ? { note: matched.note } : null),
    })
    if (out.length >= input.limit) break
  }

  return out
}

// 先验证每条素材的节点身份，再按公共任务的图片地址去重。纯工具引导图只在 referenceImages 中出现。
function indexReferenceAssetInputs(value: unknown, limit = Infinity): Map<string, RuntimeReferenceAssetInput> {
  const byUrl = new Map<string, RuntimeReferenceAssetInput>()
  if (!Array.isArray(value)) return byUrl
  for (const item of value) {
    const assetRefId = requireReferenceNodeId(item?.assetRefId)
    const record = item as Record<string, unknown>
    const url = typeof record.url === 'string' ? record.url.trim() : ''
    if (!url || byUrl.has(url)) continue
    byUrl.set(url, {
      url,
      assetId: typeof record.assetId === 'string' ? record.assetId.trim() || null : null,
      assetRefId,
      role: typeof record.role === 'string' ? record.role.trim() || null : null,
      note: typeof record.note === 'string' ? record.note.trim() || null : null,
      name: typeof record.name === 'string' ? record.name.trim() || null : null,
    })
    if (byUrl.size >= limit) break
  }
  return byUrl
}

export type DynamicReferenceEntry = NamedReferenceEntry & { name?: string | null }

type ImageReferenceInput = {
  assetInputs?: unknown
  dynamicEntries?: DynamicReferenceEntry[]
  referenceImages: string[]
}

// 按参考图顺序合并素材，已有显式绑定优先于动态引用。
export function mergeReferenceAssetInputs(input: ImageReferenceInput & { limit?: number }): RuntimeReferenceAssetInput[] {
  const limit =
    typeof input.limit === 'number' && Number.isFinite(input.limit)
      ? Math.max(1, Math.trunc(input.limit))
      : 12
  const orderedUrls = uniqueRemoteUrls(input.referenceImages, limit)
  if (!orderedUrls.length) return []

  const explicitByUrl = indexReferenceAssetInputs(input.assetInputs, limit)
  const dynamicByUrl = new Map<string, RuntimeReferenceAssetInput>()
  for (const item of Array.isArray(input.dynamicEntries) ? input.dynamicEntries : []) {
    const url = readRemoteUrl(item.url)
    if (!url) continue
    const label = requireReferenceNodeId(item.label)
    const name = String(item.name || '').trim()
    dynamicByUrl.set(url, {
      url,
      assetId: String(item.assetId || '').trim() || null,
      assetRefId: label,
      role: 'reference',
      note: String(item.note || '').trim() || null,
      name: name || label || null,
    })
  }

  const out: RuntimeReferenceAssetInput[] = []
  for (const url of orderedUrls) {
    const explicit = explicitByUrl.get(url)
    if (explicit) {
      out.push({
        ...explicit,
        role: explicit.role || 'reference',
      })
      continue
    }
    const dynamic = dynamicByUrl.get(url)
    if (!dynamic) continue
    out.push(dynamic)
    if (out.length >= limit) break
  }
  return out
}

// 图片编辑与远程图片任务各自选定参考图后，共用绑定规则。只有超过两张才准备参考板标签。
export function prepareImageReferences(input: ImageReferenceInput) {
  const { referenceImages, dynamicEntries } = input
  const assetInputs = mergeReferenceAssetInputs({ ...input, limit: 8 })
  const sheetEntries = referenceImages.length > 2
    ? buildNamedReferenceEntries({ assetInputs, referenceImages, fallbackPrefix: 'ref', limit: 8 })
    : null
  return { referenceImages, dynamicEntries, assetInputs, sheetEntries }
}

// 只有合成成功才按新地址重新匹配，避免把原图绑定带到参考板上。
export function resolveImageReferences(
  prepared: ReturnType<typeof prepareImageReferences>,
  sheet: UploadedReferenceSheet | null,
) {
  if (!sheet) return { referenceImages: prepared.referenceImages, assetInputs: prepared.assetInputs }
  const referenceImages = [sheet.url]
  const assetInputs = mergeReferenceAssetInputs({
    assetInputs: prepared.assetInputs,
    dynamicEntries: prepared.dynamicEntries,
    referenceImages,
    limit: 8,
  })
  return { referenceImages, assetInputs }
}

// 已绑定图片的提示词别名直接取节点 ID，保留原值，不解析文件名或资产名称。
export function buildReferenceAliasSlotBindings(input: {
  assetInputs?: unknown
  referenceImages: string[]
  limit?: number
}): ReferenceAliasSlotBinding[] {
  const limit =
    typeof input.limit === 'number' && Number.isFinite(input.limit)
      ? Math.max(1, Math.trunc(input.limit))
      : 12
  const bindings = indexReferenceAssetInputs(input.assetInputs)
  const out: ReferenceAliasSlotBinding[] = []
  for (let index = 0; index < input.referenceImages.length; index += 1) {
    const url = String(input.referenceImages[index] || '').trim()
    if (!url) continue
    const alias = bindings.get(url)?.assetRefId
    if (!alias) continue
    out.push({
      slot: `图${index + 1}`,
      alias,
    })
    if (out.length >= limit) break
  }
  return out
}

export function appendReferenceAliasSlotPrompt(input: {
  prompt: string
  assetInputs?: unknown
  referenceImages: string[]
  enabled: boolean
}): string {
  const basePrompt = String(input.prompt || '').trim()
  if (!input.enabled) return basePrompt
  const bindings = buildReferenceAliasSlotBindings({
    assetInputs: input.assetInputs,
    referenceImages: input.referenceImages,
  })
  if (bindings.length === 0) return basePrompt
  const mappingHint = [
    '非拼图参考图别名映射（图位与别名必须一一对应）：',
    ...bindings.map((item) => `- ${item.slot} -> @${item.alias}`),
    '约束：',
    '- 在最终执行提示词中使用 @别名 时，必须与上述图位映射保持一致，禁止互换。',
    '- 未出现在上述映射里的图位，禁止臆造新的 @别名。',
  ].join('\n')
  return [basePrompt, mappingHint].filter(Boolean).join('\n\n')
}
