// 首页、会话及节点提示词共用的原子 Skill 标签和单次替换事务。
import React from 'react'
import { Node, type Editor } from '@tiptap/core'
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react'
import { TextSelection } from '@tiptap/pm/state'
import { closeHistory } from '@tiptap/pm/history'
import { preserveTokenSelection, removeInlineToken } from '../reference-editor/inlineToken'
import type { SelectedSkill } from './skillSelection'
import { ChatSkillToken } from '@/page/canvaspage/chat/ChatSkillToken'
import { createInlineSkillCaretPlugin } from './inlineSkillCaret'
import { MaterialContext } from '@/page/canvaspage/chat/mention/chatEditorContext'

// 输入锁由 React 上下文实时驱动，避免 setEditable 不发更新时标签保留旧删除按钮；删除仍为可撤销事务。
function InlineSkillToken(props: NodeViewProps) {
  const skill = props.node.attrs.skill as SelectedSkill
  const { disabled } = React.useContext(MaterialContext)
  return <NodeViewWrapper as="span" contentEditable={false} data-skill-key={skill.key}
    className="inline-flex max-w-full align-middle text-foreground"
    onMouseDown={preserveTokenSelection}>
    <ChatSkillToken inline skill={skill} disabled={disabled} onClear={() => removeInlineToken(props, disabled)} />
  </NodeViewWrapper>
}

export const InlineSkillNode = Node.create({
  name: 'chatSkill', group: 'inline', inline: true, atom: true,
  // 完整目录信息只存编辑器运行态，保存和发送另行投影 key/name/range。
  addAttributes() { return { skill: { default: null } } },
  // 外来 HTML 不得伪造执行身份。
  parseHTML() { return [] },
  // 导出与复制均为可读普通正文。
  renderHTML({ node }) { return ['span', {}, `/${node.attrs.skill.name}`] },
  // 剪贴板不携带可执行选择状态。
  renderText({ node }) { return `/${node.attrs.skill.name}` },
  // 三个输入入口共用同一标签视图。
  addNodeView() { return ReactNodeViewRenderer(InlineSkillToken) },
  // 三个输入入口共用 Skill 边界光标显示，正文和序列化仍使用同一原子节点。
  addProseMirrorPlugins() { return [createInlineSkillCaretPlugin()] },
})

// 在一次可撤销事务中删除旧标签，再映射原选区插入唯一新标签；不裁剪其他文字。
export function replaceEditorSkill(editor: Editor, skill: SelectedSkill | null, range: { from: number; to: number } = editor.state.selection): boolean {
  if (editor.isDestroyed || !editor.isEditable || skill?.disabled) return false
  const transaction = closeHistory(editor.state.tr)
  const old: Array<{ pos: number; size: number }> = []
  transaction.doc.descendants((node, pos) => { if (node.type.name === 'chatSkill') old.push({ pos, size: node.nodeSize }) })
  for (const item of old.reverse()) transaction.delete(item.pos, item.pos + item.size)
  const from = transaction.mapping.map(range.from)
  const to = transaction.mapping.map(range.to)
  if (skill) {
    const { range: _range, ...identity } = skill
    transaction.replaceWith(from, to, editor.schema.nodes.chatSkill.create({ skill: identity }))
    transaction.setSelection(TextSelection.create(transaction.doc, from + 1))
  }
  editor.view.dispatch(transaction.scrollIntoView())
  editor.view.dispatch(closeHistory(editor.state.tr))
  editor.commands.focus()
  return true
}
