// 已结束交互的问询共用可折叠题答记录，只读待答卡仍显示等待提示。
import { IconMessageQuestion } from '@tabler/icons-react'
import { useEffect } from 'react'
import type { MuseAnswers, MuseAskCard } from '@/api/museChatProtocol'
import { Collapsible, CollapsibleContent } from '@/components/ui/collapsible'
import { displayQuestionAnswer } from './askUserQuestions'
import { ChatDisclosureTrigger } from './ChatDisclosureTrigger'
import type { ChatDisclosure } from './useChatDisclosures'

export type AskUserHistory = 'record' | 'submitted' | 'unanswered'

// 取消和直接发送均显示未回答，提交受理后回看本次答案，正式回答以服务端为准。
export function AskUserSummaryCard({ ask, disclosure, history, submittedAnswers, fromForm }: {
  ask: MuseAskCard; disclosure?: ChatDisclosure; history?: AskUserHistory; submittedAnswers?: MuseAnswers; fromForm?: boolean
}) {
  const record = history === 'submitted' ? disclosure?.askRecord : undefined
  useEffect(() => {
    if (submittedAnswers && record && record.answers !== submittedAnswers) record.save(submittedAnswers)
  }, [submittedAnswers, record])
  // 取消终态仍可能带有旧答案，待答卡的预填值也不能作为提交结果。
  const values = history === 'unanswered' || ask.status === 'cancelled' ? undefined
    : history === 'submitted' ? submittedAnswers ?? record?.answers : ask.answers
  const answers = <dl className="space-y-2 text-xs">{ask.questions.map(question => <div key={question.id}>
    <dt className="text-muted-foreground">{question.question}</dt>
    <dd className="m-0 whitespace-pre-wrap">{values && question.id in values ? displayQuestionAnswer(question, values[question.id]) : '未回答'}</dd>
  </div>)}</dl>

  if (ask.status === 'awaiting' && !history) return <section className="my-3 rounded-xl border p-3 text-sm" aria-label="问答记录">
    <p className="mb-2 text-xs text-muted-foreground">等待回答</p>
    {answers}
  </section>

  // 列表统一管理开合，只有独立使用时才按表单切换设置初始值。
  return <Collapsible open={disclosure?.open} defaultOpen={!disclosure && fromForm} onOpenChange={disclosure?.onOpenChange} render={<section />} className="mt-1 mb-3 data-closed:mb-1" aria-label="问答记录">
    <ChatDisclosureTrigger>
      <IconMessageQuestion aria-hidden size={15} />
      <span>询问</span>
    </ChatDisclosureTrigger>
    {/* 间距和边框放在测量层内，收起时随内容一起归零。 */}
    <CollapsibleContent keepMounted className="tc-chat-disclosure-panel">
      <div className="mt-1 rounded-xl border p-3 text-sm">{answers}</div>
    </CollapsibleContent>
  </Collapsible>
}
