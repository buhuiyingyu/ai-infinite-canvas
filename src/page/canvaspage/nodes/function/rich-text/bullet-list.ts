import type { Editor } from '@tiptap/core'

export function toggleBulletList(editor: Editor): void {
  editor.chain().focus().toggleBulletList().run()
}
