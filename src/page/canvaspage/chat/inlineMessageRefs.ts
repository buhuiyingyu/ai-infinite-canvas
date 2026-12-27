// 将用户消息中的 Skill 和素材按同一正文坐标排序，旧消息没有范围时保持普通文字。
import type { SkillRef } from '@/api/skillRef'
import type { MuseRef } from '@/api/museChatProtocol'

// 只渲染明确保存且与原文匹配的范围；不从同名普通文字推断引用。
export function splitTextByInlineRefs(text: string, refs: MuseRef[], skills: SkillRef[]) {
  const ranges = [...refs, ...skills].flatMap(ref => (ref.range ?? []).map(([start, end]) => ({ ref, start, end })))
    .filter(({ ref, start, end }) => start >= 0 && end > start && end <= text.length && text.slice(start, end) === `${'key' in ref ? '/' : '@'}${ref.name}`)
    .sort((a, b) => a.start - b.start)
  const parts: Array<{ text: string; ref?: MuseRef | SkillRef }> = []
  let cursor = 0
  for (const item of ranges) {
    if (item.start < cursor) continue
    if (cursor < item.start) parts.push({ text: text.slice(cursor, item.start) })
    parts.push({ text: text.slice(item.start, item.end), ref: item.ref })
    cursor = item.end
  }
  if (cursor < text.length) parts.push({ text: text.slice(cursor) })
  return parts
}
