// 首页和 AI 对话的正文入口，负责会话草稿、工具栏选区与发送快捷键的衔接。
import React from 'react'
import type { SkillItem, SkillMode } from '@/api/skills'
import { ReferenceEditor } from '@/page/components/reference-editor/ReferenceEditor'
import { useReferenceEditor } from '@/page/components/reference-editor/useReferenceEditor'
import { selectChatSkill, useAiChatRuntimeStore } from '@/stores/chatRuntimeStore'
import { registerChatSkillEditor } from './chatSkillActions'
import { chatEditorDocument, readChatEditorDocument, syncDocumentWithCaret } from './mention/chatEditorDocument'
import type { ChatMaterial } from './mention/chatMentionMaterials'
import { useChatSkillPickerTrigger } from './useChatSkillPickerTrigger'

// 将会话运行态接入共享编辑器；@ 沿用候选菜单，斜杠查询交给所属入口的三栏 Skill 面板。
export function ChatReferenceEditor({ sessionId, focusRef, materials, disabled, placeholder, mode, onInputKeyDown, onOpenSkillPicker, belowCaret = false, autoFocus = true }: {
  belowCaret?: boolean
  autoFocus?: boolean
  focusRef?: React.Ref<{ focus: (options?: FocusOptions) => void }>;
  sessionId: string; materials: ChatMaterial[]; disabled: boolean; placeholder: string; mode: SkillMode;
  onPickSkill: (skill: SkillItem, text: string) => void
  onOpenSkillPicker?: () => void
  onInputKeyDown?: (event: React.KeyboardEvent<HTMLElement>) => void
}) {
  const runtime = useAiChatRuntimeStore(state => state.runtimeBySessionId[sessionId])
  const state = useReferenceEditor({
    surface: belowCaret ? 'home' : 'chat', instanceKey: sessionId, disabled, placeholder, skillMode: mode,
    content: chatEditorDocument(runtime?.draft ?? '', runtime?.museMentions ?? [], runtime?.selectedSkills ?? []),
    // 仅新选 Skill 时应用会话模式规则，普通输入只更新草稿和各处范围。
    onChange(value) {
      useAiChatRuntimeStore.getState().updateSessionRuntime(sessionId, current => {
        const next = { ...current, draft: value.draft, museMentions: value.mentions, selectedSkills: value.skills }
        return value.skills[0] && value.skills[0].key !== current.selectedSkills[0]?.key ? selectChatSkill(next, value.skills[0]) : next
      })
    },
  })
  const { editor } = state
  useChatSkillPickerTrigger(state, onOpenSkillPicker)
  // 工具栏选择通过注册的编辑器保留正文选区。
  React.useEffect(() => editor ? registerChatSkillEditor(sessionId, editor) : undefined, [editor, sessionId])
  React.useImperativeHandle(focusRef, () => ({
    // 面板展开只恢复可编辑正文的焦点，锁定期间忽略外部聚焦请求。
    focus() { if (!disabled && editor?.isEditable) editor.commands.focus() },
  }), [editor, disabled])
  // 外部恢复草稿或重命名素材时保留当前光标，不把回读写成新一次输入。
  React.useEffect(() => {
    if (!editor || !runtime) return
    const current = readChatEditorDocument(editor.state.doc)
    if (current.draft === runtime.draft && JSON.stringify(current.mentions) === JSON.stringify(runtime.museMentions)
      && JSON.stringify(current.skills) === JSON.stringify(runtime.selectedSkills)) return
    const caret = current.offsetAt(editor.state.selection.from)
    syncDocumentWithCaret(editor, chatEditorDocument(runtime.draft, runtime.museMentions, runtime.selectedSkills), Math.min(caret, runtime.draft.length))
  }, [editor, runtime?.draft, runtime?.museMentions, runtime?.selectedSkills])
  // 只在编辑器创建时按入口配置聚焦，解锁或普通重渲染不抢走用户焦点。
  React.useEffect(() => { if (autoFocus && !disabled) editor?.commands.focus('end') }, [editor])

  // 全部素材参与编号和标签展示，正文候选排除文本附件与不可用素材。
  const candidates = materials.filter(item => item.type !== 'text' && !item.disabledReason)
  return <ReferenceEditor state={state} materials={materials} candidates={candidates} empty={!runtime?.draft} onInputKeyDown={onInputKeyDown} />
}
