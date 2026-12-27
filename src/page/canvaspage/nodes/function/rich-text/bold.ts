import type { Editor } from '@tiptap/core'

export function toggleBold(editor: Editor): void {
  editor.chain().focus().toggleBold().run()
}
