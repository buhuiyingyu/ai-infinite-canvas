// 仅为聊天展示分配各段正文，在轮末按生成类型和状态合并提示并统计任务数。
import type { MuseMediaPart, MusePart, MuseToolPart } from '@/api/museChatProtocol'
import type { ChatMessage } from '@/stores/chatRuntimeStore'

type GenerationPart = MuseToolPart | MuseMediaPart
type GenerationHint = { part: GenerationPart; count: number }
export type ChatBubbleParts = { body: MusePart[]; generationHints: GenerationHint[] }

// generate_audio 可通过公开工具事件进入列表，无需扩展已知事件白名单。
const generationTools = new Set(['generate_image', 'generate_video', 'generate_audio'])
const mediaKinds = new Set(['image', 'video', 'audio'])

// 清单媒体的进度由清单展示，文本生成、编辑等其他活动仍留在原处。
function isGenerationHint(part: MusePart): part is GenerationPart {
  return part.type === 'media'
    ? !part.checklist_id && mediaKinds.has(part.kind)
    : generationTools.has(part.type)
}

// 同类同状态共用首个片段的展示位置。媒体提交和处理中共用文案，失败原因不同则分别保留。
function summarizeGenerationHints(tasks: Iterable<GenerationPart>): GenerationHint[] {
  const groups = new Map<string, GenerationHint>()
  for (const part of tasks) {
    const status = part.status === 'submitted' ? 'in_progress' : part.status
    const key = part.type === 'media'
      ? JSON.stringify([part.type, part.kind, status, status === 'failed' ? part.error_message : null])
      : JSON.stringify([part.type, status])
    const group = groups.get(key)
    if (group) group.count++
    else groups.set(key, { part, count: 1 })
  }
  return [...groups.values()]
}

// 只汇总连续的同轮助手消息。按调用或任务身份去重，在最后一段输出各组的当前数量。
export function groupChatGenerationHints(messages: readonly ChatMessage[]): ChatBubbleParts[] {
  const pending = new Map<string, GenerationPart>()
  return messages.map((message, index) => {
    const body: MusePart[] = []
    for (const part of message.parts ?? []) {
      if (message.role === 'assistant' && isGenerationHint(part)) {
        // 工具调用与媒体任务没有共同计数依据，同一身份重复出现时沿用首次顺序并读取后一个片段。
        const id = part.type === 'media' ? part.job_id : part.tool_call_id
        pending.set(`${part.type}:${id}`, part)
      } else body.push(part)
    }
    const next = messages[index + 1]
    if (message.runId && next?.role === 'assistant' && next.runId === message.runId) {
      return { body, generationHints: [] }
    }
    const generationHints = summarizeGenerationHints(pending.values())
    pending.clear()
    return { body, generationHints }
  })
}
