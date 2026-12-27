// 聊天工具栏的 Skill 面板沿用当前会话及输入锁，使用共用三栏浏览与确认入口。
import React from 'react'
import { cn } from 'cn'
import { SkillIcon } from '@/page/components/skills/SkillIcon'
import { Button } from '@/components/AppButton'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { isChatInputLocked, useAiChatRuntimeStore } from '@/stores/chatRuntimeStore'
import type { SkillItem } from '@/api/skills'
import { SkillPickerPanel } from '@/page/components/skills/SkillPickerPanel'
import { captureChatSkillPickerRange, chatSkillEditorElement, pickChatSkill } from '../chat/chatSkillActions'
import { useUIStore } from '@/stores/uiStore'

// 按钮与斜杠共用面板并独立记录替换范围，取消保留正文；只读仍可浏览，确认前检查身份与实时锁。
export default function CanvasSkillMenu({ open, onOpenChange, composerLocked }: { open: boolean; onOpenChange: (open: boolean) => void; composerLocked: boolean }) {
  const sessionId = useAiChatRuntimeStore(state => state.currentSessionId)
  const runtime = useAiChatRuntimeStore(state => state.runtimeBySessionId[state.currentSessionId])
  const applied = React.useRef(false)
  React.useEffect(() => {
    if (open) { applied.current = false; useUIStore.getState().setActivePanel(null) }
  }, [open])
  React.useEffect(() => open && !composerLocked ? captureChatSkillPickerRange(sessionId) : undefined, [open, composerLocked, sessionId])

  // 共用写入入口执行单选替换和模式联动；禁用项、只读状态与旧会话回调不能写回。
  const useSkill = (skill: SkillItem) => {
    const state = useAiChatRuntimeStore.getState()
    if (composerLocked || state.currentSessionId !== sessionId || isChatInputLocked(sessionId) || skill.disabled) return
    applied.current = true
    pickChatSkill(sessionId, skill)
    onOpenChange(false)
  }

  return <Popover open={open} onOpenChange={onOpenChange}>
    <PopoverTrigger render={<Button aria-label="Skill" title="选择 Skill" variant="ghost" size="icon" className={cn('size-8 text-[#4a5160]', Boolean(runtime?.selectedSkills.length) && '[&>svg]:text-[#7b5bff]')} aria-expanded={open} aria-pressed={Boolean(runtime?.selectedSkills.length)} />}><SkillIcon /></PopoverTrigger>
    {/* 关闭时子内容已卸载；隐藏退场外壳，避免描边缩成顶部横线。 */}
    <PopoverContent finalFocus={() => applied.current ? chatSkillEditorElement(sessionId) ?? true : true} align="start" side="top" sideOffset={8} className="skill-picker-popover overflow-hidden rounded-[18px] p-0 data-closed:hidden!">
      {open && <SkillPickerPanel key={sessionId} mode={runtime?.composerMode ?? 'video'} selected={runtime?.selectedSkills ?? []}
        disabled={composerLocked} onUse={useSkill} onClose={() => onOpenChange(false)} />}
    </PopoverContent>
  </Popover>
}
