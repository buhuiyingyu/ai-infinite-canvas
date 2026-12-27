// 从固定的输入快照组装 Muse v2 请求；文本附件正文只进入画布 text 节点。
import { buildSkillRefs } from '@/page/components/skills/inlineSkill'
import type { SkillRef } from '@/api/skillRef'
import type { MuseChatRequest } from '@/api/museChatProtocol'

// 使用 projectId/flowId 绑定当前画布；正文与 Skill 范围从同一快照投影，业务有效性交给后端。
export function buildChatSendRequestPayload(input: {
  requestText: string; selectedSkills: SkillRef[]; requestSessionKey: string
  currentProjectId: string; currentFlowId: string; userMessageId: string
}): MuseChatRequest {
  if (!input.currentProjectId.trim() || !input.currentFlowId.trim()) throw new Error('缺少画布身份，无法发送')
  return { prompt: input.requestText, skillRefs: buildSkillRefs(input.requestText, input.selectedSkills),
    sessionId: input.requestSessionKey, requestId: input.userMessageId, museMode: 'agent',
    projectId: input.currentProjectId, flowId: input.currentFlowId }
}
