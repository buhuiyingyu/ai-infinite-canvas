// 首页 Skill 入口复用三栏选择面板，浏览后确认使用，再将焦点交回会话编辑器。
import React from 'react'
import { captureChatSkillPickerRange, chatSkillEditorElement } from '@/page/canvaspage/chat/chatSkillActions'
import { useAiChatRuntimeStore } from '@/stores/chatRuntimeStore'
import { cn } from 'cn'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { buttonVariants } from '@/components/ui/button'
import { SkillPickerPanel } from '@/page/components/skills/SkillPickerPanel'
import type { SelectedSkill } from '@/page/components/skills/skillSelection'
import type { SkillItem, SkillMode } from '@/api/skills'
import { SkillIcon } from '@/page/components/skills/SkillIcon'

// 首页面板打开时独立记录替换范围，取消保留正文；已有 Skill 时图标保持紫色，禁用时不展示内容。
export function HomeSkillPicker({ mode, selected = [], disabled, onPick, open, onOpenChange }: {
  mode: SkillMode; selected?: readonly SelectedSkill[]; disabled: boolean; onPick: (skill: SkillItem) => void
  open: boolean; onOpenChange: (open: boolean) => void
}) {
  const applied = React.useRef(false)
  const sessionId = useAiChatRuntimeStore(state => state.currentSessionId)
  React.useEffect(() => { if (open) applied.current = false }, [open])
  React.useEffect(() => open && !disabled ? captureChatSkillPickerRange(sessionId) : undefined, [open, disabled, sessionId])
  return <Popover open={open && !disabled} onOpenChange={onOpenChange}>
    <PopoverTrigger disabled={disabled} aria-label="Skill" title="选择 Skill" className={cn(buttonVariants({ variant: 'ghost', size: 'icon' }), 'size-8 text-[#4a5160]', selected.length > 0 && '[&>svg]:text-[#7b5bff]')}>
      <SkillIcon />
    </PopoverTrigger>
    <PopoverContent finalFocus={() => applied.current ? chatSkillEditorElement(useAiChatRuntimeStore.getState().currentSessionId) ?? true : true}
      align="start" side="bottom" sideOffset={8} className="skill-picker-popover overflow-hidden rounded-[18px] p-0 data-closed:hidden!" aria-label="选择 Skill">
      {open && !disabled && <SkillPickerPanel mode={mode} selected={selected} onClose={() => onOpenChange(false)}
        onUse={skill => { if (disabled || skill.disabled) return; applied.current = true; onPick(skill); onOpenChange(false) }} />}
    </PopoverContent>
  </Popover>
}
