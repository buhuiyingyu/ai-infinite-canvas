// 会话与画布节点共用素材引用聚合规则，每个来源只记录一次，@ 的所有位置放入二维 range；
// 未被 @ 引用的附图与「加入会话」素材不带 range。文本和引用分开传，LC 只认这里给出的 id。
import type { MuseCanvasRef } from '@/api/museCanvasTypes'
import { requireReferenceNodeId } from '../canvasReferenceId'

export type ChatMentionTarget = Pick<MuseCanvasRef, 'type' | 'id' | 'name'> & { sourceKey?: string }

// 输入框里的一个 @：start/end 是在草稿里的位置。
export type ChatMention = ChatMentionTarget & { start: number; end: number }

// 将候选名称格式化为输入框中的 @ 文本。
export function mentionText(name: string): string {
  return `@${name}`
}

// 会话和画布按 UTF-16 半开区间核对完整 @ 名称，不能将同名普通文字自动转成引用。
export function matchesMentionRange(prompt: string, name: string, range: [number, number]): boolean {
  const start = range[0], end = range[1]
  return range.length === 2 && Number.isInteger(start) && Number.isInteger(end) && start >= 0 && end > start && end <= prompt.length
    && prompt.slice(start, end) === mentionText(name)
}

// 草稿变化后重算 @ 的位置：改动区间之前的不动、之后的平移；和改动重叠的视为用户删掉了这个 @。
export function rebaseChatMentions(prevText: string, nextText: string, mentions: ChatMention[]): ChatMention[] {
  if (!mentions.length || prevText === nextText) return mentions
  let prefix = 0
  const maxPrefix = Math.min(prevText.length, nextText.length)
  while (prefix < maxPrefix && prevText[prefix] === nextText[prefix]) prefix += 1
  let suffix = 0
  const maxSuffix = Math.min(prevText.length, nextText.length) - prefix
  while (
    suffix < maxSuffix &&
    prevText[prevText.length - 1 - suffix] === nextText[nextText.length - 1 - suffix]
  ) suffix += 1
  const editEnd = prevText.length - suffix
  const delta = nextText.length - prevText.length
  return mentions.flatMap((item) => {
    if (item.end <= prefix) return [item]
    if (item.start >= editEnd) return [{ ...item, start: item.start + delta, end: item.end + delta }]
    return []
  })
}

// 按来源节点聚合全部有效 @，保留素材顺序并按最终正文排序每个来源的位置；不改写原始素材。
export function buildMuseRefs(input: {
  prompt: string
  offset: number
  mentions: ChatMention[]
  nodes?: ChatMentionTarget[]
  assets?: Array<{ id: string; name: string; kind: 'image' | 'video' | 'audio' | 'text' | 'entity' }>
}): MuseCanvasRef[] {
  const refs: MuseCanvasRef[] = []
  const refsById = new Map<string, MuseCanvasRef>()
  for (const node of input.nodes ?? (input.assets ?? []).map(asset => ({ type: asset.kind, id: asset.id, name: asset.name }))) {
    requireReferenceNodeId(node?.id)
    if (refsById.has(node.id)) continue
    const ref: MuseCanvasRef = { type: node.type, id: node.id, name: node.name }
    refs.push(ref)
    refsById.set(node.id, ref)
  }
  for (const item of input.mentions) {
    const ref = refsById.get(requireReferenceNodeId(item.id))
    if (!ref) throw new Error('参考素材对应节点不存在')
    if (ref.type !== item.type) throw new Error('参考素材类型与上游节点不一致')
    if (ref.type === 'text') continue
    const range: [number, number] = [item.start + input.offset, item.end + input.offset]
    if (!matchesMentionRange(input.prompt, item.name, range)) continue
    // 同一身份使用同一正文别名；不回写素材、节点或上传回执。
    if (ref.range && ref.name !== item.name) continue
    ref.name = item.name
    if (!ref.range) ref.range = []
    ref.range.push(range)
  }
  for (const ref of refs) ref.range?.sort((a, b) => a[0] - b[0])
  return refs
}

// 气泡按共用定位规则把每个 @ 渲染成标签；范围与原文不符时保留普通正文。
export function splitTextByMuseRefs<T extends { name: string; range?: Array<[number, number]> }>(
  text: string,
  refs: T[] | undefined,
): Array<{ text: string; ref?: T }> {
  const ranged = (refs ?? [])
    .flatMap((ref) => ref.range?.map(([start, end]) => ({ ref, start, end })) ?? [])
    .filter(item => matchesMentionRange(text, item.ref.name, [item.start, item.end]))
    .sort((a, b) => a.start - b.start)
  const parts: Array<{ text: string; ref?: T }> = []
  let cursor = 0
  for (const item of ranged) {
    if (item.start < cursor) continue
    if (item.start > cursor) parts.push({ text: text.slice(cursor, item.start) })
    parts.push({ text: text.slice(item.start, item.end), ref: item.ref })
    cursor = item.end
  }
  if (cursor < text.length) parts.push({ text: text.slice(cursor) })
  return parts
}
