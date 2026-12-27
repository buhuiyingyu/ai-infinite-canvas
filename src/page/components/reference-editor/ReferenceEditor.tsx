// 三个入口共用的正文、占位提示和两类候选菜单，入口专属的提示词建议通过 children 提供。
import React from 'react'
import { EditorContent } from '@tiptap/react'
import { MaterialContext } from '@/page/canvaspage/chat/mention/chatEditorContext'
import type { ChatMaterial } from '@/page/canvaspage/chat/mention/chatMentionMaterials'
import { ChatMaterialMenu } from '@/page/canvaspage/chat/mention/ChatMaterialMenu'
import '@/page/canvaspage/chat/chatReferenceEditor.less'
import { SkillSlashMenu } from '../skills/SkillSlashMenu'
import type { ReferenceEditorState } from './useReferenceEditor'
import { useReferenceMenu, type ReferenceMenuOptions } from './useReferenceMenu'

type Props = ReferenceMenuOptions & {
  state: ReferenceEditorState
  materials: ChatMaterial[]
  empty: boolean
  onInputKeyDown?: React.KeyboardEventHandler<HTMLElement>
  onWheelCapture?: React.WheelEventHandler<HTMLDivElement>
  children?: React.ReactNode
}

// 保留各入口的 @ 菜单与滚轮边界；节点 Skill 使用自身尺寸，会话的斜杠查询由所属面板接管。
export function ReferenceEditor({ state, materials, empty, onInputKeyDown, onWheelCapture, children, ...options }: Props) {
  const { editor, surface, disabled, placeholder, skillMode, trigger, closeMenu, syncQuery } = state
  const { query, slash, getTriggerRect, handleMenuKey, materialMenu, skillMenu } = useReferenceMenu(state, options)
  const home = surface === 'home'
  const node = surface === 'node'
  const placement = home ? 'bottom' : 'top'
  const width = home ? 240 : 340
  // 胶囊按钮保留原生键盘激活，不触发正文发送；输入法与候选按原优先级处理。
  function handleKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (disabled) { event.preventDefault(); return }
    if ((event.target as HTMLElement).closest('button')) return
    if (!editor || event.nativeEvent.isComposing || editor.view.composing || (node && event.nativeEvent.keyCode === 229)) return
    if (handleMenuKey(event)) return
    if (node || event.target === editor.view.dom) onInputKeyDown?.(event)
  }

  return <MaterialContext.Provider value={{ materials, disabled }}><div className={`relative min-w-0${home ? ' home-chat-reference-field' : ''}`}
    onPointerDownCapture={event => { if (disabled) event.preventDefault() }}
    onFocusCapture={event => { if (disabled) event.target.blur() }}
    onCompositionStart={closeMenu}
    onCompositionEnd={() => requestAnimationFrame(() => { if (editor && !editor.isDestroyed) syncQuery(editor) })}
    onKeyDownCapture={handleKeyDown}>
    {empty && <span data-reference-placeholder className={node
      ? 'pointer-events-none absolute left-0 top-0 text-[13px] font-light leading-6 text-[#9AA3B2]'
      : 'pointer-events-none absolute left-0 text-sm leading-[24px] text-muted-foreground'}>{placeholder}</span>}
    <EditorContent editor={editor} onWheelCapture={onWheelCapture} />
    {query && !disabled && <ChatMaterialMenu {...materialMenu} inline={node} anchor={editor?.view.dom ?? null}
      getTriggerRect={getTriggerRect} width={width} placement={placement} compactEmpty={home} />}
    {node && slash && skillMode && !disabled && <SkillSlashMenu {...skillMenu} mode={skillMode} source="node"
      query={slash.query} anchor={editor?.view.dom ?? null} getTriggerRect={getTriggerRect} placement={placement} />}
    {!disabled && !trigger && children}
  </div></MaterialContext.Provider>
}
