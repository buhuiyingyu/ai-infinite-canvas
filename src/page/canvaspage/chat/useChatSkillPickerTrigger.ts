// 将首页及 AI 会话正文中的斜杠查询交给工具栏三栏面板，保留替换范围并避免取消后重复唤起。
import React from 'react'
import { isHistoryTransaction } from '@tiptap/pm/history'
import type { Transaction } from '@tiptap/pm/state'
import type { ReferenceEditorState } from '@/page/components/reference-editor/useReferenceEditor'
import { readChatEditorDocument } from './mention/chatEditorDocument'

// 新输入的查询最多自动唤起一次；初始草稿、撤销重做与仅移动焦点不打开面板。
export function useChatSkillPickerTrigger({ editor, trigger, disabled, closeMenu }: ReferenceEditorState, onOpen?: () => void) {
  const openedDocument = React.useRef(editor?.state.doc)
  React.useEffect(() => {
    openedDocument.current = editor?.state.doc
    if (!editor) return
    // 撤销可能恢复折叠光标后的斜杠，不能抢走焦点，否则下一次重做会落到面板搜索框。
    const rememberHistory = ({ transaction }: { transaction: Transaction }) => {
      if (isHistoryTransaction(transaction)) openedDocument.current = editor.state.doc
    }
    editor.on('transaction', rememberHistory)
    return () => { editor.off('transaction', rememberHistory) }
  }, [editor])
  React.useEffect(() => {
    if (!editor || disabled || !onOpen || trigger?.kind !== 'skill' || openedDocument.current === editor.state.doc) return
    openedDocument.current = editor.state.doc
    const value = readChatEditorDocument(editor.state.doc)
    // 面板打开后复制本次选区，确认沿用单次替换事务；取消只清理面板记录，保留原查询文字。
    editor.commands.setTextSelection({ from: value.positionAt(trigger.start), to: value.positionAt(trigger.end) })
    closeMenu()
    onOpen()
  }, [editor, trigger, disabled, closeMenu, onOpen])
}
