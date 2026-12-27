import type { Editor } from '@tiptap/core'

export function selectParagraphStyle(editor: Editor, value: string | null): void {
  if (value === null) return
  const level = Number(value) as 0 | 1 | 2 | 3 | 4 | 5 | 6
  if (level) editor.chain().focus().setHeading({ level }).run()
  else editor.chain().focus().setParagraph().run()
}
