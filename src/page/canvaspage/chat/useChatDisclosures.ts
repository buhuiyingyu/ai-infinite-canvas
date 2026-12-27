// 按公开片段保存开合选择，按问询动作保存已提交答案，独立于服务端消息。
import { createContext, useContext, useMemo, useState, type Dispatch, type SetStateAction } from 'react'
import type { MuseActivityPart, MuseAnswers, MuseAskCard, MuseTodoCard, MuseToolPart } from '@/api/museChatProtocol'
import type { ChatMessage } from '@/stores/chatRuntimeStore'
import { museActionKey } from './MuseToolPartCard'

type DetailPart = MuseActivityPart | MuseToolPart | MuseAskCard | MuseTodoCard
export type ChatDisclosure = {
  open: boolean
  onOpenChange: (open: boolean) => void
  automatic: boolean
  askRecord?: { answers?: MuseAnswers; save: (answers: MuseAnswers) => void }
}
export type ChatDisclosureState = {
  choices: Record<string, boolean>
  askRecords?: Record<string, MuseAnswers>
}

// 由抽屉外层持有，切换紧凑入口时消息列表会卸载，手动选择仍须保留。
export const ChatDisclosureContext = createContext<[ChatDisclosureState, Dispatch<SetStateAction<ChatDisclosureState>>] | null>(null)

// 历史消息默认收起，新增消息默认展开，只有手动选择覆盖初始状态。
export function useChatDisclosures(sessionKey: string, messages: ChatMessage[]) {
  const local = useState<ChatDisclosureState>({ choices: {} })
  const [{ choices, askRecords }, setState] = useContext(ChatDisclosureContext) ?? local
  // 生成提示可移到同轮最后一条气泡，开合仍按片段所属的原消息判断。
  const historyIds = useMemo(() => new Set(messages.filter(message => message.fromHistory).map(message => message.id)), [messages])

  // 问询开合跟随原片段，答案按动作隔离，避免同一位置换题后回显上一次的提交。
  return function disclosureFor(runId: string | undefined, part: DetailPart): ChatDisclosure {
    const key = JSON.stringify([sessionKey, runId, part.type,
      part.type === 'card.todo_list' ? part.plan_id : [part.message_id, part.part_index]])
    const choice = choices[key]
    const answerKey = part.type === 'card.ask_user' && part.status === 'awaiting' && runId && part.action_id
      ? museActionKey(sessionKey, runId, part.action_id) : undefined
    return {
      open: choice ?? !historyIds.has(part.message_id),
      automatic: choice === undefined,
      askRecord: answerKey ? {
        answers: askRecords?.[answerKey],
        // 仅在提交回答受理后保存，取消和直接发送不写入草稿。
        save(answers) {
          setState(current => ({ ...current, askRecords: { ...current.askRecords, [answerKey]: answers } }))
        },
      } : undefined,
      // 只由用户交互覆盖默认值，后续增量和历史快照不重置选择。
      onOpenChange(open) {
        setState(current => ({ ...current, choices: { ...current.choices, [key]: open } }))
      },
    }
  }
}
