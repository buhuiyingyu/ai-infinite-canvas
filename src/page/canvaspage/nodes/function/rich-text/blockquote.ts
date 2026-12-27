import type { Editor } from '@tiptap/core'

export function toggleBlockquote(editor: Editor): void {
  editor.chain().focus().toggleBlockquote().run()
}
