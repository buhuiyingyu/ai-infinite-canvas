import type { SelectedSkill as SkillItem } from '@/page/components/skills/skillSelection'
import React from 'react'
import { renderTextDocument, resolveTextDocument } from '@/page/canvaspage/nodes/taskNode/richTextDocument'
import type { TextNodeDraft } from '@/page/canvaspage/nodes/taskNode/textNodeContent'
import { EmptyNodeContent } from './EmptyNodeContent'
import './richText.less'

const RichTextEditor = React.lazy(() => import('./RichTextEditor').then((module) => ({
  default: module.RichTextEditor,
})))

export type TextContentProps = {
  onSkillChange?: (skill: SkillItem | null) => void
  isEditing: boolean
  text: string
  textFontSize: number
  textFontWeight: React.CSSProperties['fontWeight']
  contentRef: React.RefObject<HTMLElement | null>
  onStartEditing: () => void
  onDraftChange: (value: TextNodeDraft) => void
  onCommit: () => void
  onCancel: () => void
}

// 从所选结果的 HTML 正文建立预览与临时编辑文档，编辑时保留斜杠选取 Skill 的入口。
export function TextContent({
  onSkillChange,
  isEditing,
  text,
  textFontSize,
  textFontWeight,
  contentRef,
  onStartEditing,
  onDraftChange,
  onCommit,
  onCancel,
}: TextContentProps) {
  const resolved = React.useMemo(() => {
    try {
      const value = resolveTextDocument(text)
      return { document: value, preview: renderTextDocument(value) }
    } catch {
      return null
    }
  }, [text])
  const contentStyle: React.CSSProperties = {
    fontSize: textFontSize,
    fontWeight: textFontWeight,
  }
  const setContentRef = (element: HTMLElement | null) => {
    contentRef.current = element
  }
  // 空白与已有正文的预览均交给 React Flow 拖动；双击是否进入编辑由父节点按操作区与 Try 显隐判断。
  const isEmptyPreview = resolved?.document.content?.every((node) => node.type === 'paragraph' && !node.content?.length) ?? false
  return !resolved ? (
    <div className="tc-task-node__text-preview flex-1 w-full min-w-0 min-h-0 h-full max-w-full box-border border-0 bg-transparent leading-normal overflow-auto pr-1 cursor-grab" ref={setContentRef} style={contentStyle}>
      <p role="alert">此文本包含无法识别的格式，原始数据已保留。</p>
      <pre className="whitespace-pre-wrap">{text}</pre>
    </div>
  ) : isEditing ? (
    <React.Suspense fallback={null}>
      <RichTextEditor
        onSkillChange={onSkillChange}
        document={resolved.document}
        contentRef={contentRef}
        onChange={onDraftChange}
        onCommit={onCommit}
        onCancel={onCancel}
        style={contentStyle}
      />
    </React.Suspense>
  ) : (
    <div
      ref={setContentRef}
      className="tc-task-node__text-preview tc-rich-text flex-1 w-full min-w-0 min-h-0 h-full max-w-full box-border border-0 bg-transparent leading-normal overflow-auto pr-1 cursor-grab whitespace-pre-wrap"
      onDoubleClick={onStartEditing}
      style={contentStyle}
    >
      {isEmptyPreview
        ? <EmptyNodeContent kind="text" />
        : resolved.preview}
    </div>
  )
}
