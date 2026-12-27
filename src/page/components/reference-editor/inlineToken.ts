// 素材和 Skill 行内标签共用的选区保护与删除事务。
import type { NodeViewProps } from '@tiptap/react'
import { closeHistory } from '@tiptap/pm/history'
import type { MouseEvent } from 'react'

// 按下移除按钮时保留编辑器选区，标签其他位置仍交由编辑器处理。
export function preserveTokenSelection(event: MouseEvent<HTMLSpanElement>) {
  if ((event.target as Element).closest('button')) event.preventDefault()
}

// 点击时读取最新位置，只删除当前标签，输入锁定或标签已失效时不提交事务。
export function removeInlineToken({ editor, getPos, node }: NodeViewProps, disabled: boolean) {
  const pos = getPos()
  if (disabled || !editor.isEditable || pos === undefined) return
  // 删除前后各切分一次历史，使相邻输入和标签删除可以分别撤销。
  editor.view.dispatch(closeHistory(editor.state.tr).delete(pos, pos + node.nodeSize))
  editor.view.dispatch(closeHistory(editor.state.tr))
  editor.commands.focus()
}
