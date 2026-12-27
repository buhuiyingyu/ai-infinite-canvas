import { SkillSlashMenu, type SkillSlashMenuHandle } from '@/page/components/skills/SkillSlashMenu'
import { parseSkillSlash } from '@/page/components/skills/skillSelection'
import type { SelectedSkill as SkillItem } from '@/page/components/skills/skillSelection'
import type { Editor } from '@tiptap/core'
import { Button } from '@/components/AppButton'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { textExtensions } from '@/page/canvaspage/nodes/taskNode/richTextDocument'
import type { TextNodeDraft } from '@/page/canvaspage/nodes/taskNode/textNodeContent'
import {
  IconBold as Bold,
  IconItalic as Italic,
  IconList as List,
  IconListNumbers as ListOrdered,
  IconBlockquote as Quote,
  IconStrikethrough as Strikethrough,
  IconUnderline as Underline,
} from '@tabler/icons-react'
import type { JSONContent } from '@tiptap/core'
import { EditorContent, useEditor, useEditorState } from '@tiptap/react'
import React from 'react'
import { toggleBlockquote } from '../../function/rich-text/blockquote'
import { toggleBold } from '../../function/rich-text/bold'
import { toggleBulletList } from '../../function/rich-text/bullet-list'
import { toggleItalic } from '../../function/rich-text/italic'
import { toggleOrderedList } from '../../function/rich-text/ordered-list'
import { selectParagraphStyle } from '../../function/rich-text/paragraph'
import { toggleStrike } from '../../function/rich-text/strike'
import { toggleUnderline } from '../../function/rich-text/underline'

const paragraphStyles = [
  { value: '0', label: '正文' },
  ...[1, 2, 3, 4, 5, 6].map((level) => ({ value: String(level), label: `标题 ${level}` })),
]

type Props = {
  onSkillChange?: (skill: SkillItem | null) => void
  document: JSONContent
  onChange: (draft: TextNodeDraft) => void
  onCommit: () => void
  onCancel: () => void
  contentRef: React.RefObject<HTMLElement | null>
  style: React.CSSProperties
}

// 手写及生成正文统一读取 HTML；空文档使用空串，避免保存占位段落。
function readTextNodeDraft(editor: Editor): TextNodeDraft {
  return { html: editor.isEmpty ? '' : editor.getHTML() }
}

// 用精简工具栏编辑本地富文本草稿，失焦或点击保存时提交；保留已有正文格式和编辑器快捷键。
export function RichTextEditor({ onSkillChange, document: sourceDocument, onChange, onCommit, onCancel, contentRef, style }: Props) {
  const [initialDocument] = React.useState(sourceDocument)
  const editorUiId = React.useId()
  const selectOpenRef = React.useRef(false)
  const rootRef = React.useRef<HTMLDivElement>(null)
  // 菜单 Portal 也属于编辑器，避免点选 Skill 或格式菜单时提前提交。
  const isEditorUi = React.useCallback((target: EventTarget | null) => {
    if (!(target instanceof Node)) return false
    return Boolean(rootRef.current?.contains(target)) || (
      target instanceof Element && target.closest('[data-text-editor-owner]')?.getAttribute('data-text-editor-owner') === editorUiId
    )
  }, [editorUiId])
  const [skillRange, setSkillRange] = React.useState<{ from: number; to: number; query: string } | null>(null)
  const skillMenuRef = React.useRef<SkillSlashMenuHandle>(null)
  // 用 ProseMirror 的文本块偏移定位，避免按纯文本长度破坏跨块或带格式文档。
  const syncSkillRange = (current: Editor) => {
    if (!onSkillChange || current.view.composing || !current.state.selection.empty || !current.isFocused) { setSkillRange(null); return }
    const { $from } = current.state.selection
    const prefix = $from.parent.textBetween(0, $from.parentOffset, '\n', '\ufffc')
    const match = parseSkillSlash(prefix, prefix.length)
    setSkillRange(match ? { from: $from.pos - (match.end - match.start), to: $from.pos, query: match.query } : null)
  }
  const editor = useEditor({
    extensions: textExtensions,
    content: initialDocument,
    autofocus: 'end',
    enableInputRules: false,
    enablePasteRules: false,
    editorProps: { attributes: { role: 'textbox', 'aria-label': '文本内容', 'aria-multiline': 'true', spellcheck: 'false' } },
    onUpdate: ({ editor }) => { if (!editor.view.composing) onChange(readTextNodeDraft(editor)); syncSkillRange(editor) },
    onSelectionUpdate: ({ editor }) => syncSkillRange(editor),
  })
  // 首次挂载不提交草稿，避免仅聚焦就把生成结果改写为手动编辑。
  useEditorState({ editor, selector: ({ editor }) => editor?.state })
  // 富文本查询已保存 ProseMirror 起点，直接测量 /，保留跨段落与格式位置。
  const getSkillTriggerRect = React.useCallback(() => editor && !editor.isDestroyed && skillRange
    ? editor.view.coordsAtPos(skillRange.from, 1) : null, [editor, skillRange])

  React.useEffect(() => {
    // 外部点击提交正文，带归属标记的浮层仍算编辑器内部。
    const handleOutsidePointer = (event: PointerEvent) => {
      if (event.target instanceof Element && event.target.closest('.tc-task-node__text-inline-edit')) return
      if (event.target instanceof Node && !isEditorUi(event.target)) onCommit()
    }
    window.document.addEventListener('pointerdown', handleOutsidePointer)
    return () => window.document.removeEventListener('pointerdown', handleOutsidePointer)
  }, [onCommit, isEditorUi])

  if (!editor) return null
  const actions = [
    { label: '加粗', icon: Bold, active: editor.isActive('bold'), run: () => toggleBold(editor) },
    { label: '斜体', icon: Italic, active: editor.isActive('italic'), run: () => toggleItalic(editor) },
    { label: '下划线', icon: Underline, active: editor.isActive('underline'), run: () => toggleUnderline(editor) },
    { label: '删除线', icon: Strikethrough, active: editor.isActive('strike'), run: () => toggleStrike(editor) },
    { label: '无序列表', icon: List, active: editor.isActive('bulletList'), run: () => toggleBulletList(editor) },
    { label: '有序列表', icon: ListOrdered, active: editor.isActive('orderedList'), run: () => toggleOrderedList(editor) },
    { label: '引用', icon: Quote, active: editor.isActive('blockquote'), run: () => toggleBlockquote(editor) },
  ]
  return (
    <div
      ref={rootRef}
      className="nodrag nopan flex flex-col flex-1 min-w-0 min-h-0 w-full"
      onKeyDown={(event) => event.stopPropagation()}
      onKeyDownCapture={(event) => {
        if (event.nativeEvent.isComposing || editor.view.composing) return
        if (skillRange && skillMenuRef.current?.onKeyDown(event)) return
        if (event.key === 'Escape') {
          if (selectOpenRef.current) return
          event.preventDefault()
          event.stopPropagation()
          onCancel()
        }
        if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); event.stopPropagation(); onCommit() }
      }}
      onCompositionEnd={() => requestAnimationFrame(() => {
        if (editor.isDestroyed) return
        onChange(readTextNodeDraft(editor))
        syncSkillRange(editor)
      })}
      onBlur={(event) => {
        if (event.relatedTarget instanceof Node && !isEditorUi(event.relatedTarget)) onCommit()
      }}
    >
      {skillRange && <SkillSlashMenu ref={skillMenuRef} mode="text" source="node" query={skillRange.query} anchor={editor.view.dom} getTriggerRect={getSkillTriggerRect} ownerId={editorUiId} onClose={() => setSkillRange(null)} onPick={skill => {
        editor.chain().focus().deleteRange({ from: skillRange.from, to: skillRange.to }).run()
        onSkillChange?.(skill)
        setSkillRange(null)
      }} />}
      <div className="tc-rich-text-toolbar flex items-start gap-2 pb-2 mb-2 text-foreground shrink-0" role="group" aria-label="文本格式">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
        <Select
          items={paragraphStyles}
          value={String([1, 2, 3, 4, 5, 6].find((level) => editor.isActive('heading', { level })) || 0)}
          onOpenChange={(open) => { selectOpenRef.current = open }}
          onValueChange={(value) => selectParagraphStyle(editor, value)}>
          <SelectTrigger size="sm" aria-label="段落样式"><SelectValue /></SelectTrigger>
          <SelectContent data-text-editor-owner={editorUiId} className="nodrag nopan" align="start" alignItemWithTrigger={false} finalFocus={() => editor.view.dom}>
            {paragraphStyles.map(({ value, label }) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
          </SelectContent>
        </Select>
        <TooltipProvider delay={300}>
          {actions.map(({ label, icon: Icon, active, run }) => (
            <Tooltip key={label}>
              <TooltipTrigger render={
                <Button type="button" variant={active ? 'secondary' : 'ghost'} size="icon-xs" aria-label={label}
                  aria-pressed={active} onMouseDown={(event) => event.preventDefault()} onClick={run}>
                  <Icon size={14} aria-hidden="true" />
                </Button>
              } />
              <TooltipContent data-text-editor-owner={editorUiId}>{label}</TooltipContent>
            </Tooltip>
          ))}
        </TooltipProvider>
        </div>
        <Button type="button" variant="secondary" size="xs" className="ml-auto shrink-0"
          onMouseDown={(event) => event.preventDefault()} onClick={onCommit}>保存</Button>
      </div>
      <div ref={(element) => { contentRef.current = element }} className="tc-task-node__text-preview tc-rich-text flex-1 w-full min-w-0 min-h-0 h-full max-w-full box-border border-0 bg-transparent leading-normal overflow-auto pr-1 cursor-text whitespace-pre-wrap" style={style}>
        <EditorContent editor={editor} className="h-full" />
      </div>
    </div>
  )
}
