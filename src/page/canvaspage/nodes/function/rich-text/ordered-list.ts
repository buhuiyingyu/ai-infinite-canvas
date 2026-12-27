import type { Editor } from '@tiptap/core'

export function toggleOrderedList(editor: Editor): void {
  editor.chain().focus().toggleOrderedList().run()
}
