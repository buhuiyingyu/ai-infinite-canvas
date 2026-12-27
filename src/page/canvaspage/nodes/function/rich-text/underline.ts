import type { Editor } from '@tiptap/core'

export function toggleUnderline(editor: Editor): void {
  editor.chain().focus().toggleUnderline().run()
}
