import type { Editor } from '@tiptap/core'

export function toggleItalic(editor: Editor): void {
  editor.chain().focus().toggleItalic().run()
}
