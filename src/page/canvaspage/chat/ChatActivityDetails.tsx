// 保持活动详情原有的纯文本段落布局，仅渐显展开中的公开思考增量。
import type { ReactNode } from 'react'
import type { MuseActivityPart } from '@/api/museChatProtocol'
import type { StreamGlyph } from './streamTextAnimation'
import { useStreamTextAnimation } from './useStreamTextAnimation'

// 按段落在原文中的位置截取动画范围，跨段的长文本分组不能包含分段空行。
function renderParagraph(text: string, offset: number, glyphs?: readonly StreamGlyph[]) {
  if (!glyphs?.length || offset + text.length <= glyphs[0].start) return text
  const nodes: ReactNode[] = []
  let cursor = 0
  for (const glyph of glyphs) {
    if (glyph.start >= offset + text.length) break
    if (glyph.end <= offset) continue
    const start = Math.max(0, glyph.start - offset)
    const end = Math.min(text.length, glyph.end - offset)
    if (cursor < start) nodes.push(text.slice(cursor, start))
    nodes.push(<span key={glyph.start} data-stream-onset={glyph.onset}>{text.slice(start, end)}</span>)
    cursor = end
  }
  if (cursor < text.length) nodes.push(text.slice(cursor))
  return nodes
}

// 捕获分隔符以保留 CRLF、缩进和重复段落的真实偏移，段内单次换行仍由样式展示。
export function ChatActivityDetails({ name, text, thinking, enabled }: {
  name?: string
  text?: string
  thinking?: MuseActivityPart
  enabled: boolean
}) {
  const { ref, glyphs } = useStreamTextAnimation(thinking, enabled)
  const paragraphs: ReactNode[] = []
  let offset = 0
  for (const paragraph of text?.split(/(\r?\n(?:[ \t]*\r?\n)+)/) ?? []) {
    if (paragraph.trim()) {
      paragraphs.push(<p key={paragraphs.length}>{renderParagraph(paragraph, offset, glyphs)}</p>)
    }
    offset += paragraph.length
  }
  return <div ref={ref} className="flex flex-col gap-1.5 whitespace-pre-wrap leading-[18px]">
    {name ? <p className="wrap-anywhere">{name}</p> : null}
    {paragraphs}
  </div>
}
