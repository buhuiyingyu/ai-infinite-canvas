import type { Editor } from '@tiptap/core'

export function toggleStrike(editor: Editor): void {
  editor.chain().focus().toggleStrike().run()
}
