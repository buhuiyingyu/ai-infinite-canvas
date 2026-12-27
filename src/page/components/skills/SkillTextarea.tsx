// 给现有 TextareaField 添加斜杠选择，保持原有 @、建议和输入事件的调用顺序。
import React from 'react'
import { TextareaField } from '@/components/form-fields'
import type { SkillItem, SkillMode, SkillSource } from '@/api/skills'
import { parseSkillSlash, removeSkillSlash, type SkillSlash } from './skillSelection'
import { SkillSlashMenu, type SkillSlashMenuHandle } from './SkillSlashMenu'
import { getTextareaCaretMetrics } from '@/page/canvaspage/nodes/taskNode/getTextareaCaretMetrics'

type Props = React.ComponentProps<typeof TextareaField> & {
  skillMode?: SkillMode; skillSource?: SkillSource;
  onSkillPick: (skill: SkillItem, text: string) => void
}

// 仅当前聚焦输入框挂载菜单；保持原生事件顺序，选中后删除斜杠范围并恢复光标。
export function SkillTextarea({ skillMode, skillSource = 'chat', onSkillPick, ref, onChange, onSelect, onKeyDown, onBlur, onCompositionStart, onCompositionEnd, ...props }: Props) {
  const inputRef = React.useRef<HTMLTextAreaElement | null>(null)
  const menuRef = React.useRef<SkillSlashMenuHandle>(null)
  const [range, setRange] = React.useState<SkillSlash | null>(null)
  const composing = React.useRef(false)
  const lastSelection = React.useRef<{ value: string; start: number; end: number } | null>(null)
  // 原生文本域复用镜像测量，锚定查询起始 / 并计入输入区内部滚动。
  const getSkillTriggerRect = React.useCallback(() => {
    if (!inputRef.current || !range) return null
    const rect = getTextareaCaretMetrics(inputRef.current, range.start)
    return { left: rect.left, top: rect.top, bottom: rect.top + rect.lineHeight }
  }, [range])
  React.useEffect(() => { setRange(null); lastSelection.current = null }, [skillMode, props.disabled, props.readOnly])
  // 中文组合期间不查询；忽略正文与选区都未变的原生 select，避免 Escape 后 keyup 立即重开菜单。
  const sync = (element: HTMLTextAreaElement) => {
    if (!skillMode || props.disabled || props.readOnly || composing.current || document.activeElement !== element) return
    const previous = lastSelection.current
    const next = { value: element.value, start: element.selectionStart, end: element.selectionEnd }
    if (previous?.value === next.value && previous.start === next.start && previous.end === next.end) return
    lastSelection.current = next
    setRange(next.start === next.end ? parseSkillSlash(next.value, next.start) : null)
  }
  // 拒绝后端禁选项，同步删除查询后的输入记录、正文和胶囊，再恢复光标。
  const pick = (skill: SkillItem) => {
    const element = inputRef.current
    if (!range || !element || props.disabled || props.readOnly || skill.disabled) return
    const result = removeSkillSlash(element.value, range)
    // 正文由父层回写，不会触发原生 input；避免下一次相同查询被旧记录当作未变的选区。
    lastSelection.current = { value: result.value, start: result.caret, end: result.caret }
    onSkillPick(skill, result.value)
    setRange(null)
    requestAnimationFrame(() => { element.focus(); element.setSelectionRange(result.caret, result.caret) })
  }
  return <>
    <TextareaField {...props} ref={element => {
      // 同时连接内部 DOM 引用和调用方 ref，不接管原控件的挂载或卸载生命周期。
      inputRef.current = element
      if (typeof ref === 'function') ref(element)
      else if (ref) ref.current = element
    }} onChange={event => { onChange?.(event); sync(event.currentTarget) }}
      onSelect={event => { onSelect?.(event); sync(event.currentTarget) }}
      onKeyDown={event => { if (range && menuRef.current?.onKeyDown(event)) return; onKeyDown?.(event) }}
      onBlur={event => { lastSelection.current = null; if (!(event.relatedTarget instanceof Element && event.relatedTarget.closest('.skill-slash-menu'))) setRange(null); onBlur?.(event) }}
      onCompositionStart={event => { lastSelection.current = null; composing.current = true; setRange(null); onCompositionStart?.(event) }}
      onCompositionEnd={event => { composing.current = false; sync(event.currentTarget); onCompositionEnd?.(event) }} />
    {range && skillMode && !props.disabled && !props.readOnly && <SkillSlashMenu ref={menuRef} mode={skillMode} source={skillSource} query={range.query} anchor={inputRef.current} getTriggerRect={getSkillTriggerRect} onPick={pick} onClose={() => setRange(null)} />}
  </>
}
