// 为正文的 @ 素材和 / Skill 菜单统一定位、键盘导航与标签插入。
import React from 'react'
import { closeHistory } from '@tiptap/pm/history'
import type { SkillItem } from '@/api/skills'
import { readChatEditorDocument } from '@/page/canvaspage/chat/mention/chatEditorDocument'
import { sortChatMaterialCandidates, type ChatMaterial } from '@/page/canvaspage/chat/mention/chatMentionMaterials'
import { replaceEditorSkill } from '../skills/InlineSkillNode'
import type { SkillSlashMenuHandle } from '../skills/SkillSlashMenu'
import type { ReferenceEditorState } from './useReferenceEditor'

export type ReferenceMenuOptions = {
  candidates: ChatMaterial[]
  // 节点需先核实入线素材仍可用，插入成功后再通知操作区建立绑定。
  onPickMaterial?: (item: ChatMaterial, insert: () => void) => void
}

// 统一候选定位和键盘优先级，素材确认后保留事务产生的 Skill 查询。分页、禁用和高亮仍由 SkillSlashMenu 管理。
export function useReferenceMenu({ editor, surface, trigger, disabled, closeMenu, closeMaterialMenu }: ReferenceEditorState,
  { candidates, onPickMaterial }: ReferenceMenuOptions) {
  const node = surface === 'node'
  const query = trigger?.kind === 'material' ? trigger : null
  const slash = trigger?.kind === 'skill' ? trigger : null
  const menuId = React.useId()
  const skillMenu = React.useRef<SkillSlashMenuHandle>(null)
  const [active, setActive] = React.useState(0)
  const filter = query?.filter.toLowerCase()
  // 输入区提供可选素材，展示和键盘共用同一份排序。节点同时支持以素材 ID 查找入线。
  const items = query ? sortChatMaterialCandidates(candidates.filter(item => !filter
    || (item.originalName ?? item.name).toLowerCase().includes(filter)
    || (node && item.id.toLowerCase().includes(filter)))) : []
  // 搜索结果收缩时，节点保留最近的行，首页与对话回到首行。
  const last = items.length - 1
  const selected = !node && last >= 0 && active > last ? 0 : Math.min(active, last)
  React.useEffect(() => setActive(0), [query?.at, query?.filter])
  React.useEffect(() => {
    const element = editor?.view.dom
    if (!element || slash) return
    element.setAttribute('aria-expanded', String(Boolean(query)))
    if (query) element.setAttribute('aria-controls', menuId)
    else element.removeAttribute('aria-controls')
    if (query && selected >= 0) element.setAttribute('aria-activedescendant', `${menuId}-${selected}`)
    else element.removeAttribute('aria-activedescendant')
  }, [editor, query, slash, selected, menuId])

  // @ 和 / 都锚定到本次触发符，前方存在原子标签时先将正文偏移换算为编辑器位置。
  const getTriggerRect = React.useCallback(() => {
    if (!editor || editor.isDestroyed || !trigger) return null
    const offset = trigger.kind === 'material' ? trigger.at : trigger.start
    return editor.view.coordsAtPos(readChatEditorDocument(editor.state.doc).positionAt(offset), 1)
  }, [editor, trigger])

  // 只替换素材查询并关闭 @ 菜单。会话单独记录撤销步骤，节点复用紧邻的空白并保留标签显示名。
  function pickMaterial(item: ChatMaterial) {
    if (!editor || !query || disabled || item.disabledReason || (!node && item.type === 'text')) return
    // 确认素材可用后，在同一事务内插入正文与身份，保留事务新识别的 Skill 菜单。
    const insert = () => {
      const value = readChatEditorDocument(editor.state.doc)
      if (!node) editor.view.dispatch(closeHistory(editor.state.tr))
      const attrs = { id: item.id, sourceKey: item.sourceKey, name: item.name, kind: item.type }
      const space = node && /^\s/.test(value.draft.slice(query.caret)) ? [] : [{ type: 'text', text: ' ' }]
      editor.chain().focus().insertContentAt({ from: value.positionAt(query.at), to: value.positionAt(query.caret) }, [
        { type: 'chatReference', attrs: node ? { ...attrs, displayName: item.name } : attrs }, ...space,
      ]).run()
      closeMaterialMenu()
    }
    if (onPickMaterial) onPickMaterial(item, insert)
    else insert()
  }

  // 一次事务移除旧 Skill 并替换当前查询，保留其他素材与正文。
  function pickSkill(skill: SkillItem) {
    if (!editor || !slash || disabled || skill.disabled) return
    const value = readChatEditorDocument(editor.state.doc)
    replaceEditorSkill(editor, skill, { from: value.positionAt(slash.start), to: value.positionAt(slash.end) })
    closeMenu()
  }

  // 菜单处理过的按键不触发发送或生成；会话三栏面板接管前也消费 Enter，避免提交斜杠查询。
  function handleMenuKey(event: React.KeyboardEvent): boolean {
    if (slash) {
      if (!node) {
        if (event.key !== 'Enter') return false
        event.preventDefault()
        event.stopPropagation()
        return true
      }
      if (skillMenu.current?.onKeyDown(event)) return true
      // 节点菜单刚挂载、句柄尚未就绪时，Enter 也不能落到生成入口。
      if (event.key !== 'Enter') return false
    } else if (!query || !['ArrowDown', 'ArrowUp', 'Enter', 'Tab', 'Escape'].includes(event.key)) return false
    event.preventDefault()
    event.stopPropagation()
    if (slash) return true
    if (event.key === 'Escape') closeMenu()
    else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const step = event.key === 'ArrowDown' ? 1 : -1
      setActive(index => items.length ? ((node ? index : selected) + step + items.length) % items.length : 0)
    } else if (selected >= 0) pickMaterial(items[selected])
    return true
  }

  return { query, slash, getTriggerRect, handleMenuKey,
    materialMenu: { id: menuId, items, selected, hasMaterials: candidates.length > 0, onPick: pickMaterial, onHover: setActive },
    skillMenu: { ref: skillMenu, onPick: pickSkill, onClose: closeMenu } }
}
