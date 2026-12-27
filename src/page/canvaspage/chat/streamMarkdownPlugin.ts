// 在 Markdown 已解析的普通文字上标记短时渐显范围，不拆分语法、代码和表格。
import type { Element, ElementContent, Root, Text } from 'hast'
import type { StreamGlyph } from './streamTextAnimation'

// 仅处理可与源码精确对齐的文本节点，实体解码、转义等偏移不确定时保留原文。
function markText(node: Text, source: string, glyphs: readonly StreamGlyph[]): ElementContent[] {
  const start = node.position?.start.offset
  const end = node.position?.end.offset
  if (start === undefined || end === undefined || end <= glyphs[0].start || source.slice(start, end) !== node.value) return [node]
  const result: ElementContent[] = []
  let cursor = start
  for (const glyph of glyphs) {
    if (glyph.start >= end) break
    if (glyph.start < start || glyph.end > end) continue
    if (cursor < glyph.start) result.push({ type: 'text', value: source.slice(cursor, glyph.start) })
    result.push({
      type: 'element', tagName: 'span', properties: { 'data-stream-onset': glyph.onset },
      children: [{ type: 'text', value: source.slice(glyph.start, glyph.end) }],
    })
    cursor = glyph.end
  }
  if (cursor === start) return [node]
  if (cursor < end) result.push({ type: 'text', value: source.slice(cursor, end) })
  return result
}

// 只访问本批文字所在的子树，容器、链接和强调节点沿用 ReactMarkdown 的渲染器。
export function streamMarkdownPlugin(source: string, glyphs: readonly StreamGlyph[]) {
  // 递归处理可见文本所在的元素，跳过结构化区域和已稳定的段落。
  function markElement(element: Element) {
    if (['pre', 'code', 'table'].includes(element.tagName)) return
    const end = element.position?.end.offset
    if (end !== undefined && end <= glyphs[0].start) return
    element.children = element.children.flatMap(child => {
      if (child.type === 'element') markElement(child)
      return child.type === 'text' ? markText(child, source, glyphs) : [child]
    })
  }

  return () => (tree: Root) => {
    for (const child of tree.children) {
      if (child.type === 'element') markElement(child)
    }
  }
}
