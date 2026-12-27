export type AideaonImageDragMeta = {
  label?: string
  prompt?: string
  sourceKind?: string
  sourceNodeId?: string
  sourceIndex?: number
  shotNo?: number
}

export type AideaonImageDragPayload = {
  url: string
  label?: string
  prompt?: string
  sourceKind?: string
  sourceNodeId?: string
  sourceIndex?: number
  shotNo?: number
}

const trimString = (value: unknown): string => (typeof value === 'string' ? value.trim() : '')

const parseAideaonImageDragPayload = (raw: string): AideaonImageDragPayload | null => {
  const trimmed = trimString(raw)
  if (!trimmed) return null

  try {
    const parsed = JSON.parse(trimmed) as unknown
    if (typeof parsed === 'string') {
      const url = trimString(parsed)
      return url ? { url } : null
    }
    if (!parsed || typeof parsed !== 'object') return null
    const record = parsed as Record<string, unknown>
    const url = trimString(record.url)
    if (!url) return null
    const payload: AideaonImageDragPayload = { url }
    const label = trimString(record.label)
    const prompt = trimString(record.prompt)
    const sourceKind = trimString(record.sourceKind)
    const sourceNodeId = trimString(record.sourceNodeId)
    const sourceIndexRaw = Number(record.sourceIndex)
    const shotNoRaw = Number(record.shotNo)
    if (label) payload.label = label
    if (prompt) payload.prompt = prompt
    if (sourceKind) payload.sourceKind = sourceKind
    if (sourceNodeId) payload.sourceNodeId = sourceNodeId
    if (Number.isFinite(sourceIndexRaw)) payload.sourceIndex = Math.max(0, Math.trunc(sourceIndexRaw))
    if (Number.isFinite(shotNoRaw)) payload.shotNo = Math.max(1, Math.trunc(shotNoRaw))
    return payload
  } catch {
    return trimmed ? { url: trimmed } : null
  }
}

export const getAideaonImageDragPayload = (dataTransfer: DataTransfer | null | undefined): AideaonImageDragPayload | null => {
  if (!dataTransfer) return null
  const raw = dataTransfer.getData('application/aideaon-image-url')
  if (raw) return parseAideaonImageDragPayload(raw)
  const fallback = dataTransfer.getData('text/plain')
  return parseAideaonImageDragPayload(fallback)
}

export function setAideaonImageDragData(
  evt: React.DragEvent,
  url: string,
  meta?: AideaonImageDragMeta,
): void {
  const trimmed = (url || '').trim()
  if (!trimmed) return
  if (!evt.dataTransfer) return

  try {
    evt.dataTransfer.effectAllowed = 'copy'
  } catch {
    // 浏览器不支持该操作时跳过。
  }

  // 供画布拖放处理读取。
  try {
    const payload: AideaonImageDragPayload = { url: trimmed }
    const label = trimString(meta?.label)
    const prompt = trimString(meta?.prompt)
    const sourceKind = trimString(meta?.sourceKind)
    const sourceNodeId = trimString(meta?.sourceNodeId)
    if (label) payload.label = label
    if (prompt) payload.prompt = prompt
    if (sourceKind) payload.sourceKind = sourceKind
    if (sourceNodeId) payload.sourceNodeId = sourceNodeId
    if (Number.isFinite(meta?.sourceIndex)) payload.sourceIndex = Math.max(0, Math.trunc(Number(meta?.sourceIndex)))
    if (Number.isFinite(meta?.shotNo)) payload.shotNo = Math.max(1, Math.trunc(Number(meta?.shotNo)))
    evt.dataTransfer.setData('application/aideaon-image-url', JSON.stringify(payload))
  } catch {
    // 浏览器不支持该操作时跳过。
  }

  // 为 Safari 等浏览器提供纯文本回退。
  try {
    evt.dataTransfer.setData('text/plain', trimmed)
  } catch {
    // 浏览器不支持该操作时跳过。
  }
}
