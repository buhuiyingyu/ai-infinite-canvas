// 首页与画布输入区共用的素材展示和正文引用同步，保留发送及历史快照原值。
import { remapSkillsForMentions } from '@/page/components/skills/inlineSkill'
import type { ChatSessionRuntimeState } from '@/stores/chatRuntimeStore'
import type { ChatAttachmentItem } from './ChatAttachments'
import { readChatAuditDisplay } from './chatAuditMaterials'
import { reconcileChatMentions, type ChatMaterial } from './mention/chatMentionMaterials'

// 素材条和正文候选只显示当前素材的审核标记，不沿用条目中残留的旧提示。
export function displayChatAttachment(item: ChatAttachmentItem): ChatAttachmentItem {
  return { ...item, auditStatus: undefined, auditError: undefined, ...readChatAuditDisplay(item) }
}

// 素材编号变化时一起平移 Skill 范围，正文和引用未变时返回原对象，避免重复写入会话。
export function reconcileComposerMentions(current: ChatSessionRuntimeState, materials: ChatMaterial[]): ChatSessionRuntimeState {
  const next = reconcileChatMentions(current.draft, current.museMentions, materials)
  if (next.draft === current.draft && JSON.stringify(next.mentions) === JSON.stringify(current.museMentions)) return current
  return {
    ...current,
    draft: next.draft,
    selectedSkills: remapSkillsForMentions(current.draft, current.selectedSkills, current.museMentions, materials),
    museMentions: next.mentions,
  }
}
