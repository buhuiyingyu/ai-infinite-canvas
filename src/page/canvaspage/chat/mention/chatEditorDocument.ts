// 在编辑器节点位置与接口 UTF-16 正文位置之间转换，引用节点始终作为整体。
import type { Editor, JSONContent } from '@tiptap/core'
import type { Node } from '@tiptap/pm/model'
import type { ChatMention } from '../museRefs'
import type { SelectedSkill } from '@/page/components/skills/skillSelection'

// 由现有草稿及有效引用构建单段编辑文档，换行使用 hardBreak 保留。
export function chatEditorDocument(draft: string, mentions: ChatMention[], skills: SelectedSkill[] = []): JSONContent {
  const content: JSONContent[] = []
  // 纯文本按换行拆分，避免将 HTML 或剪贴板内容解释为节点。
  const appendText = (text: string) => text.split('\n').forEach((line, index) => {
    if (index) content.push({ type: 'hardBreak' })
    if (line) content.push({ type: 'text', text: line })
  })
  let cursor = 0
  const tokens = [
    ...mentions.map(mention => ({ start: mention.start, end: mention.end, text: `@${mention.name}`,
      node: { type: 'chatReference', attrs: { id: mention.id, sourceKey: mention.sourceKey, name: mention.name, kind: mention.type } } as JSONContent })),
    ...skills.slice(0, 1).flatMap(skill => (skill.range ?? []).slice(0, 1).map(([start, end]) => ({ start, end, text: `/${skill.name}`,
      node: { type: 'chatSkill', attrs: { skill } } as JSONContent }))),
  ]
  for (const token of tokens.sort((a, b) => a.start - b.start)) {
    if (token.start < cursor || draft.slice(token.start, token.end) !== token.text) continue
    appendText(draft.slice(cursor, token.start))
    content.push(token.node)
    cursor = token.end
  }
  appendText(draft.slice(cursor))
  return { type: 'doc', content: [{ type: 'paragraph', content }] }
}

// 自动同步先原位更新标签属性，再替换必要的正文差异；不新增撤销记录，也不清空重做记录或触发用户编辑回调。
export function syncChatEditorDocument(editor: Editor, document: JSONContent): void {
  const next = editor.schema.nodeFromJSON(document)
  const transaction = editor.state.tr.setMeta('addToHistory', false).setMeta('preventUpdate', true)
  next.descendants((node, pos) => {
    const previous = pos < transaction.doc.content.size ? transaction.doc.nodeAt(pos) : null
    if (node.type.name === 'chatReference' && previous?.type === node.type && previous.attrs.sourceKey === node.attrs.sourceKey && !node.sameMarkup(previous)) {
      transaction.setNodeMarkup(pos, undefined, node.attrs)
    }
  })
  const start = transaction.doc.content.findDiffStart(next.content)
  if (start !== null) {
    const end = transaction.doc.content.findDiffEnd(next.content)!
    // 重复正文的首尾差异可能交叠，按 ProseMirror 的内容长度修正边界。
    const overlap = start - Math.min(end.a, end.b)
    if (overlap > 0) { end.a += overlap; end.b += overlap }
    transaction.replace(start, end.a, next.slice(start, end.b))
  }
  if (transaction.docChanged) editor.view.dispatch(transaction)
}

// 外部草稿和节点绑定按正文偏移恢复光标，标签增减后不能沿用旧文档的 ProseMirror 位置。
export function syncDocumentWithCaret(editor: Editor, document: JSONContent, caret: number): void {
  syncChatEditorDocument(editor, document)
  editor.commands.setTextSelection(readChatEditorDocument(editor.state.doc).positionAt(caret))
}

// 同一次遍历产出正文、引用范围及双向位置转换；emoji 按 JS 字符串的 UTF-16 长度计算。
export function readChatEditorDocument(doc: Node) {
  let draft = ''
  const mentions: ChatMention[] = []
  const skills: SelectedSkill[] = []
  const spans: Array<{ pos: number; size: number; start: number; end: number; atom: boolean }> = []
  doc.descendants((node, pos) => {
    if (node.type.name === 'paragraph' && pos > 0) draft += '\n'
    const start = draft.length
    if (node.type.name === 'chatReference') {
      draft += `@${node.attrs.name}`
      mentions.push({ id: node.attrs.id, sourceKey: node.attrs.sourceKey ?? undefined, name: node.attrs.name, type: node.attrs.kind, start, end: draft.length })
    } else if (node.type.name === 'chatSkill') {
      draft += `/${node.attrs.skill.name}`
      skills.push({ ...node.attrs.skill, range: [[start, draft.length]] })
    } else if (node.isText) draft += node.text
    else if (node.type.name === 'hardBreak') draft += '\n'
    else return
    spans.push({ pos, size: node.nodeSize, start, end: draft.length, atom: !node.isText })
  })
  return { draft, mentions, skills,
    // 菜单查询使用光标前的正文偏移，不使用 ProseMirror 的节点长度。
    offsetAt(pos: number) {
      const span = spans.find(span => pos >= span.pos && pos < span.pos + span.size)
      if (span) return span.start + (span.atom ? 0 : pos - span.pos)
      return spans.filter(span => span.pos < pos).at(-1)?.end ?? 0
    },
    // 将正文替换范围转换回编辑器位置；引用内部的偏移钳制到节点边界。
    positionAt(offset: number) {
      const span = spans.find(span => offset >= span.start && offset < span.end)
      if (span) return span.pos + (span.atom ? 0 : offset - span.start)
      return spans.at(-1) ? spans.at(-1)!.pos + spans.at(-1)!.size : 1
    },
  }
}
