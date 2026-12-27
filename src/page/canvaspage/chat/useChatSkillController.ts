// 适配会话运行态中的 Skill 选择；首页交接由恢复流程处理，不在画布自动发送。
import { pickChatSkill } from './chatSkillActions'
import type { SkillItem } from '@/api/skills'
import { isChatInputLocked } from '@/stores/chatRuntimeStore'
import type { useAiChatDialogController } from './useAiChatDialogController'

// 只协调 Skill 输入，首页已在跳转前发送，画布不得根据路由状态再次提交。
export function useChatSkillController(controller: ReturnType<typeof useAiChatDialogController>) {
  const sessionId = controller.effectiveChatSessionKey
  // 捕获后的旧回调同样检查实时会话锁，避免准备期间替换模式或选择。
  const pickSkill = (skill: SkillItem, _text: string) => {
    if (isChatInputLocked(sessionId) || controller.isSessionSending || skill.disabled) return
    pickChatSkill(sessionId, skill)
  }
  return { pickSkill }
}
