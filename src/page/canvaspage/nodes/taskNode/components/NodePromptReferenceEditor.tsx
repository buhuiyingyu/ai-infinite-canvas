// 节点提示词入口，负责入线素材、审核展示、节点绑定回写和生成快捷键。
import React from 'react'
import type { JSONContent } from '@tiptap/core'
import type { SkillRef } from '@/api/skillRef'
import type { SkillMode } from '@/api/skills'
import { ReferenceEditor } from '@/page/components/reference-editor/ReferenceEditor'
import { useReferenceEditor } from '@/page/components/reference-editor/useReferenceEditor'
import type { SelectedSkill as SkillItem } from '@/page/components/skills/skillSelection'
import { remapSkillsForMentions } from '@/page/components/skills/inlineSkill'
import { chatEditorDocument, readChatEditorDocument, syncDocumentWithCaret } from '@/page/canvaspage/chat/mention/chatEditorDocument'
import { reconcileChatMentions, type ChatMaterial } from '@/page/canvaspage/chat/mention/chatMentionMaterials'
import type { AssetMentionRef } from '../../function/actionHelpers'
import { nodePromptMaterials, readNodePromptMentions, type NodePromptMediaInput } from '../../function/nodePromptReferences'
import { matchesMentionRange, type ChatMention } from '../../../chat/museRefs'
import type { MentionSuggestionItem } from './PromptSection'
import { handleNodeWheelCapture } from '../../nodeWheel'
import { useRFStore } from '@/stores/canvasStore'
import { readCanvasAuditMaterial, readChatAuditDisplay } from '../../../chat/chatAuditMaterials'
import { useNodeAuditDisplay } from '../useNodeAuditDisplay'

type Props = {
  targetNodeId?: string
  prompt: string
  onChange: (value: string, mentions: ChatMention[], synchronize?: boolean, skills?: SkillRef[]) => void
  skill?: SkillRef | null
  mediaInputs?: NodePromptMediaInput[]
  onSubmit?: () => void
  mentionOptions: AssetMentionRef[]
  onMentionApplied?: (item: MentionSuggestionItem) => void
  onMenuOpen?: (open: boolean) => void
  skillMode?: SkillMode
  onSkillChange?: (skill: SkillItem | null, prompt?: string) => void
  readOnly: boolean
  placeholder: string
  promptSuggestions: string[]
  activeSuggestion: number
  setActiveSuggestion: React.Dispatch<React.SetStateAction<number>>
  suggestionsAllowed: boolean
  setSuggestionsEnabled: (enabled: boolean) => void
  onAcceptSuggestion: (value: string) => void
}

// 展开同一素材的全部绑定，素材与 Skill 使用替换前的同一份正文坐标。
function nodePromptDocument(prompt: string, materials: ChatMaterial[], mentions: ChatMention[], skill?: SkillRef | null) {
  const value = reconcileChatMentions(prompt, mentions, materials)
  const skills = remapSkillsForMentions(prompt, skill ? [skill] : [], mentions, materials)
  return { document: chatEditorDocument(value.draft, value.mentions, skills), mentions: value.mentions }
}

// 只比较持久化身份和正文名，缩略图、审核结果等展示变化不应触发正文同步或影响撤销。
function referenceKeys(document: JSONContent) {
  return document.content?.[0]?.content?.filter(item => item.type === 'chatReference' || item.type === 'chatSkill')
    .map(item => [item.attrs?.sourceKey, item.attrs?.name, item.attrs?.skill?.key]) ?? []
}

// 共用正文编辑和候选交互，入线绑定、提示词建议及生成仍由节点操作区处理。
export function NodePromptReferenceEditor({ targetNodeId, prompt, onChange, mediaInputs, skill, onSubmit, mentionOptions, onMentionApplied, onMenuOpen, skillMode,
  readOnly, placeholder, promptSuggestions, activeSuggestion, setActiveSuggestion, suggestionsAllowed, setSuggestionsEnabled,
  onAcceptSuggestion }: Props) {
  const onChangeRef = React.useRef(onChange)
  onChangeRef.current = onChange
  const materials = React.useMemo(() => nodePromptMaterials(mentionOptions), [mentionOptions])
  const nodes = useRFStore(state => state.nodes)
  const auditByUrl = useNodeAuditDisplay(targetNodeId)
  // 与上方参考卡读取同一来源节点和审核作用域；单独更新展示池，避免审核变化触发提示词回写。
  const displayMaterials = React.useMemo(() => materials.map(item => {
    const source = nodes.find(node => node.id === item.sourceKey)
    return source ? { ...item, auditStatus: undefined, auditError: undefined, ...readChatAuditDisplay(readCanvasAuditMaterial(source), auditByUrl) } : item
  }), [materials, nodes, auditByUrl])

  const saved = React.useMemo(() => nodePromptDocument(prompt, materials,
    readNodePromptMentions(prompt, materials, mediaInputs), skill), [prompt, materials, mediaInputs, skill])
  const state = useReferenceEditor({
    surface: 'node', content: saved.document, disabled: readOnly, placeholder, skillMode,
    // 同一次输入提交正文与所有身份，避免延迟保存只留下显示名称。
    onChange(value) { onChangeRef.current(value.draft, value.mentions, false, value.skills) },
  })
  const { editor, trigger } = state
  const query = trigger?.kind === 'material' ? trigger : null
  React.useEffect(() => onMenuOpen?.(Boolean(query)), [onMenuOpen, query])
  React.useEffect(() => {
    if (!editor) return
    let canceled = false
    // 延后至 React 提交后同步，避免 Tiptap 标签视图在组件生命周期中同步刷新。
    queueMicrotask(() => {
      if (canceled || editor.isDestroyed) return
      const current = readChatEditorDocument(editor.state.doc)
      // 即使新正文与原文完全相同，整段替换后也不能从旧编辑器复活已解除的标签。
      const value = readChatEditorDocument(editor.schema.nodeFromJSON(saved.document))
      const missingBinding = saved.mentions.some(item => !mediaInputs?.some(ref => ref.id === item.sourceKey && ref.name === item.name
        && ref.range?.some(range => range[0] === item.start && range[1] === item.end && matchesMentionRange(value.draft, item.name, range))))
      if (!readOnly && (value.draft !== prompt || missingBinding || (skill?.range?.length && !value.skills.length))) {
        onChangeRef.current(value.draft, saved.mentions, true, value.skills)
      }
      if (current.draft === prompt && JSON.stringify(referenceKeys(editor.getJSON())) === JSON.stringify(referenceKeys(saved.document))) return
      const caret = current.offsetAt(editor.state.selection.from)
      syncDocumentWithCaret(editor, saved.document, Math.min(caret, prompt.length))
    })
    return () => { canceled = true }
  }, [editor, prompt, materials, mediaInputs, skill, readOnly, saved])

  // 按节点身份核实来源可用，插入标签后仍向操作区交付原资产身份。
  function pickMaterial(item: ChatMaterial, insert: () => void) {
    const option = mentionOptions.find(candidate => candidate.nodeId === item.sourceKey)
    if (!option?.assetUrl) return
    insert()
    onMentionApplied?.({ username: option.username, display_name: option.displayName, source: 'asset',
      assetBinding: { url: option.assetUrl, assetId: option.assetId, assetRefId: option.nodeId, assetName: option.assetName } })
  }

  // 候选菜单未消费的按键才进入节点生成与提示词建议。
  function handleInputKeyDown(event: React.KeyboardEvent<HTMLElement>) {
    // 仅普通 Enter 发送；菜单确认、输入法候选及 Shift+Enter 换行均保留各自用途。
    if (onSubmit && !readOnly && event.key === 'Enter' && !event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault(); event.stopPropagation()
      if (!event.repeat) onSubmit()
      return
    }
    const mod = navigator.platform.toLowerCase().includes('mac') ? event.metaKey : event.ctrlKey
    if (mod && (event.key === ' ' || event.key === 'Space') && suggestionsAllowed) {
      event.preventDefault(); setSuggestionsEnabled(true); return
    }
    if (!promptSuggestions.length) return
    if (event.key === 'ArrowDown') { event.preventDefault(); setActiveSuggestion(index => (index + 1) % promptSuggestions.length) }
    else if (event.key === 'ArrowUp') { event.preventDefault(); setActiveSuggestion(index => (index - 1 + promptSuggestions.length) % promptSuggestions.length) }
    else if (event.key === 'Tab') { event.preventDefault(); onAcceptSuggestion(promptSuggestions[activeSuggestion]) }
  }

  // 仅正文捕获滚轮，实际滚动范围由 Tiptap 内层 DOM 决定，菜单和建议列表仍独立滚动。
  return <ReferenceEditor state={state} materials={displayMaterials} candidates={materials} empty={!prompt}
    onPickMaterial={pickMaterial} onInputKeyDown={handleInputKeyDown}
    onWheelCapture={event => handleNodeWheelCapture(event, editor?.view.dom ?? null)}>
    {promptSuggestions.length > 0 && <div onWheelCapture={handleNodeWheelCapture} className="absolute bottom-full left-0 z-20 mb-1 max-h-45 w-full overflow-y-auto rounded-lg border border-border bg-card shadow-sm">
      {promptSuggestions.map((suggestion, index) => <button key={`${index}-${suggestion.slice(0, 16)}`} type="button"
        className="block w-full px-2 py-1 text-left text-xs hover:bg-accent aria-selected:bg-accent"
        aria-selected={index === activeSuggestion} onMouseDown={event => event.preventDefault()}
        onClick={() => onAcceptSuggestion(suggestion)}>{suggestion}</button>)}
    </div>}
  </ReferenceEditor>
}
