// 管理三个输入入口共用的 Tiptap 实例、输入锁、剪贴板和光标处的互斥查询。
import React from 'react'
import type { Editor, JSONContent } from '@tiptap/core'
import { useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import type { SkillMode } from '@/api/skills'
import { chatEditorDocument, readChatEditorDocument } from '@/page/canvaspage/chat/mention/chatEditorDocument'
import { readChatMentionQuery, type ChatMentionQuery } from '@/page/canvaspage/chat/mention/chatMentionQuery'
import { InlineSkillNode } from '../skills/InlineSkillNode'
import { parseSkillSlash, type SkillSlash } from '../skills/skillSelection'
import { ReferenceNode } from './ReferenceToken'

type Trigger = ({ kind: 'material' } & ChatMentionQuery) | ({ kind: 'skill' } & SkillSlash) | null
type Options = {
  surface: 'home' | 'chat' | 'node'
  instanceKey?: string
  content: JSONContent
  disabled: boolean
  placeholder: string
  skillMode?: SkillMode
  onChange: (value: Pick<ReturnType<typeof readChatEditorDocument>, 'draft' | 'mentions' | 'skills'>) => void
}

// 以 UTF-16 正文偏移和 Skill 胶囊边界判定触发符。选区、组合输入和标签内不查询，@ 与 / 只取最近的一个。
function readTrigger(editor: Editor, skillMode?: SkillMode): Trigger {
  if (!editor.isFocused || editor.view.composing || !editor.isEditable || !editor.state.selection.empty) return null
  const value = readChatEditorDocument(editor.state.doc)
  const caret = value.offsetAt(editor.state.selection.from)
  if (value.mentions.some(item => caret > item.start && caret <= item.end)
    || value.skills.some(skill => skill.range?.some(([start, end]) => caret > start && caret <= end))) return null
  const mention = readChatMentionQuery(value.draft, caret)
  const slash = skillMode ? parseSkillSlash(value.draft, caret, value.skills.flatMap(skill => skill.range ?? [])) : null
  // 已插入的 Skill 也会序列化成 /名称，不能让后续输入重新打开它的菜单。
  const skill = slash && !value.skills.some(item => item.range?.some(([start, end]) => slash.start >= start && slash.start < end)) ? slash : null
  if (mention && (!skill || mention.at >= skill.start)) return { kind: 'material', ...mention }
  return skill ? { kind: 'skill', ...skill } : null
}

// 共用编辑和查询状态，仅在切换会话身份时重建实例。外部草稿与节点绑定仍由各入口同步。
export function useReferenceEditor({ surface, instanceKey, content, disabled, placeholder, skillMode, onChange }: Options) {
  const [trigger, setTrigger] = React.useState<Trigger>(null)
  // 菜单共用一个状态，失焦、锁定和输入法开始时一起关闭。
  const closeMenu = React.useCallback(() => setTrigger(null), [])
  // 素材插入事务可能已切换到 Skill 查询，按最新状态仅关闭 @，保留 Skill 对后续 Enter 的处理。
  const closeMaterialMenu = React.useCallback(() => setTrigger(current => current?.kind === 'material' ? null : current), [])
  // 编辑和光标移动走同一查询逻辑，组合结束时也可按当前选区重算。
  function syncQuery(current: Editor) {
    setTrigger(readTrigger(current, skillMode))
  }

  const node = surface === 'node'
  const editor = useEditor({
    extensions: [StarterKit.configure({
      heading: false, blockquote: false, bulletList: false, orderedList: false, codeBlock: false, horizontalRule: false,
      bold: false, italic: false, strike: false, code: false, link: false, underline: false,
    }), ReferenceNode, InlineSkillNode],
    content, editable: !disabled,
    editorProps: {
      attributes: {
        class: node ? 'chat-reference-editor node-prompt-reference-editor' : 'tc-ai-chat__input chat-reference-editor',
        role: 'textbox', 'aria-label': node ? '节点提示词' : '创作需求', 'aria-multiline': 'true',
        ...(node ? { 'aria-placeholder': placeholder } : {}),
        // Tiptap 刷新选项时也要保留锁定标记。
        tabindex: disabled ? '-1' : '0', 'aria-disabled': String(disabled),
      },
      // 外来内容只按纯文本插入，不能伪造带素材或 Skill 身份的标签。
      handlePaste(_view, event) {
        const text = event.clipboardData?.getData('text/plain')
        if (text === undefined) return false
        event.preventDefault()
        editor?.commands.insertContent(chatEditorDocument(text, []).content?.[0]?.content ?? [])
        return true
      },
    },
    // 同一次编辑交付正文和所有标签位置，不把 ProseMirror 节点坐标交给业务层。
    onUpdate({ editor }) { onChange(readChatEditorDocument(editor.state.doc)) },
    // 光标移动后重新识别当前查询。
    onSelectionUpdate({ editor }) { syncQuery(editor) },
    // 输入法组合期间不消费中间事务。
    onTransaction({ editor }) { if (!editor.view.composing) syncQuery(editor) },
    onBlur: closeMenu,
  }, instanceKey === undefined ? [] : [instanceKey])

  React.useLayoutEffect(() => {
    if (!editor) return
    editor.setEditable(!disabled, false)
    editor.setOptions({ editorProps: { ...editor.options.editorProps, attributes: {
      ...editor.options.editorProps.attributes, tabindex: disabled ? '-1' : '0', 'aria-disabled': String(disabled),
    } } })
    // 锁定时须同时撤销已有焦点和候选，保留正文及历史。
    if (disabled) { editor.commands.blur(); closeMenu() }
  }, [editor, disabled, closeMenu])

  return { editor, surface, disabled, placeholder, skillMode, trigger, closeMenu, closeMaterialMenu, syncQuery }
}

export type ReferenceEditorState = ReturnType<typeof useReferenceEditor>
