// 按实时正文和公开思考的源文本位置保存短时渐显时间，快照、历史和序列化数据不携带动画。
/// <reference lib="es2022.intl" />
import type { MuseActivityPart, MuseTextPart } from '@/api/museChatProtocol'

export const fadeDuration = 110
const maxInterval = 18
const maxSpread = 100
const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null

export type StreamGlyph = { start: number; end: number; onset: number }
export type StreamPart = MuseTextPart | MuseActivityPart
const timelines = new WeakMap<StreamPart, readonly StreamGlyph[]>()
const empty: readonly StreamGlyph[] = []

// 通过片段对象身份区分增量、快照和历史，即使思考和正文相同也不复用时间轴。
export function getStreamGlyphs(part: StreamPart) {
  return timelines.get(part) ?? empty
}

// 已经直接显示或播完的部分不再参与后续批次，避免快速重连或展开时文字重新变淡。
export function finishStreamText(part: StreamPart) {
  timelines.delete(part)
}

// 只切分新收到的尾部。大批次按字素边界合组，避免一次创建数千个动画。
function splitTail(segments: Intl.Segments, from: number, length: number): StreamGlyph[] {
  const stride = Math.ceil((length - from) / (maxSpread + 1))
  const result: StreamGlyph[] = []
  let start = from
  while (start < length) {
    const last = segments.containing(Math.min(length, start + stride) - 1)!
    const end = last.index + last.segment.length
    result.push({ start, end, onset: 0 })
    start = end
  }
  return result
}

// 在 React 合批前记下正文与思考的到达时间；完成事件沿用最后一批的时间，失败直接显示。
export function trackStreamText(part: StreamPart, previous?: StreamPart) {
  if (!segmenter || part.status === 'failed' || !part.text) return
  // 思考的状态事件可返回修订后的全文，旧位置无法对应时直接显示。
  if (part.type === 'thinking' && previous?.text && !part.text.startsWith(previous.text)) return
  const from = previous?.text?.length ?? 0
  const prior = previous ? getStreamGlyphs(previous) : empty
  if (part.text.length === from) {
    if (prior.length) timelines.set(part, prior)
    return
  }

  const now = performance.now()
  const glyphs = prior.filter(g => g.onset + fadeDuration > now)
  // 跨包的组合字符或表情延续原字素，不能把后半截单独隐藏。
  const segments = segmenter.segment(part.text)
  const boundary = segments.containing(from)!
  let start = from
  if (boundary.index < from) {
    start = boundary.index + boundary.segment.length
    const last = glyphs[glyphs.length - 1]
    if (last) glyphs[glyphs.length - 1] = { ...last, end: start }
  }

  const count = glyphs.length
  let first = count
  while (first > 0 && glyphs[first - 1].onset > now) first--
  glyphs.push(...splitTail(segments, start, part.text.length))
  const step = Math.min(maxInterval, maxSpread / Math.max(1, glyphs.length - first - 1))
  for (let i = first; i < glyphs.length; i++) {
    const glyph = glyphs[i]
    // 对齐预览首字的 52ms 提前量。连续来包只提前还未开始的字，不重置已显示的字。
    const onset = now + (i - first) * step - (glyph.start === 0 ? 52 : 0)
    glyphs[i] = { ...glyph, onset: i < count ? Math.min(glyph.onset, onset) : onset }
  }
  if (glyphs.length) timelines.set(part, glyphs)
}
