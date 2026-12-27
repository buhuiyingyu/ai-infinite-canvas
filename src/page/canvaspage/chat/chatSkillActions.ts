// 连接目录、工具栏与当前会话编辑器；编辑器句柄仅存模块内存，卸载即注销。
import type { Editor } from '@tiptap/core'
import { parseSkillSlash, type SelectedSkill } from '@/page/components/skills/skillSelection'
import { replaceEditorSkill } from '@/page/components/skills/InlineSkillNode'
import { isChatInputLocked, selectChatSkill, useAiChatRuntimeStore } from '@/stores/chatRuntimeStore'
import { rebaseChatMentions } from './museRefs'
import { readChatEditorDocument } from './mention/chatEditorDocument'

const editors = new Map<string, Editor>()
const pickerRanges = new WeakMap<Editor, { doc: Editor['state']['doc']; range: { from: number; to: number } }>()

// 仅保留当前挂载编辑器，清理不能移除后来挂载的同会话实例。
export function registerChatSkillEditor(sessionId: string, editor: Editor): () => void {
  editors.set(sessionId, editor)
  return () => {
    pickerRanges.delete(editor)
    if (editors.get(sessionId) === editor) editors.delete(sessionId)
  }
}

// 面板打开时保存独立替换范围；按钮重开也识别紧贴 Skill 胶囊的查询，关闭只释放记录，不删除正文。
export function captureChatSkillPickerRange(sessionId: string): (() => void) | undefined {
  const editor = editors.get(sessionId)
  if (!editor || editor.isDestroyed || !editor.isEditable) return
  const value = readChatEditorDocument(editor.state.doc)
  const selection = editor.state.selection
  const slash = selection.empty ? parseSkillSlash(value.draft, value.offsetAt(selection.from), value.skills.flatMap(skill => skill.range ?? [])) : null
  // 已有 Skill 的序列化也带 /；查询不能覆盖任何原子引用，避免工具栏重开误删已有标签。
  const overlapsToken = slash && (value.mentions.some(item => item.start < slash.end && item.end > slash.start)
    || value.skills.some(skill => skill.range?.some(([start, end]) => start < slash.end && end > slash.start)))
  const snapshot = { doc: editor.state.doc, range: slash && !overlapsToken
    ? { from: value.positionAt(slash.start), to: value.positionAt(slash.end) }
    : { from: selection.from, to: selection.to } }
  pickerRanges.set(editor, snapshot)
  return () => { if (pickerRanges.get(editor) === snapshot) pickerRanges.delete(editor) }
}

// 确认优先替换本次面板记录的范围，正文已变更则放弃旧范围；无面板记录及紧凑入口沿用原规则。
export function pickChatSkill(sessionId: string, skill: SelectedSkill | null): void {
  if (isChatInputLocked(sessionId) || skill?.disabled) return
  const editor = editors.get(sessionId)
  if (editor && !editor.isDestroyed) {
    const snapshot = pickerRanges.get(editor)
    pickerRanges.delete(editor)
    replaceEditorSkill(editor, skill, snapshot?.doc === editor.state.doc ? snapshot.range : editor.state.selection)
    return
  }
  useAiChatRuntimeStore.getState().updateSessionRuntime(sessionId, current => {
    let draft = current.draft
    let mentions = current.museMentions
    for (const [start, end] of [...(current.selectedSkills[0]?.range ?? [])].reverse()) {
      const next = draft.slice(0, start) + draft.slice(end)
      mentions = rebaseChatMentions(draft, next, mentions)
      draft = next
    }
    const start = draft.length
    if (skill) draft += `/${skill.name}`
    const next = { ...current, draft, museMentions: mentions, selectedSkills: [] }
    return skill ? selectChatSkill(next, { ...skill, range: [[start, draft.length]] }) : next
  })
}

// 应用面板关闭后将焦点交回正文，保留替换事务设置的光标位置。
export function chatSkillEditorElement(sessionId: string): HTMLElement | undefined {
  const editor = editors.get(sessionId)
  return editor && !editor.isDestroyed && editor.isEditable ? editor.view.dom : undefined
}
