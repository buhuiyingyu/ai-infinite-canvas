// 同一问询在逐题作答和只读回看之间切换，取消和直接发送均不向摘要传递草稿。
import { useId, useState, type Dispatch, type SetStateAction } from 'react'
import { IconChevronLeft } from '@tabler/icons-react'
import { Button } from '@/components/AppButton'
import type { MuseAskCard, MuseAnswers } from '@/api/museChatProtocol'
import { mergeAskPrefill, validateAskAnswers } from './askUserQuestions'
import { AskUserAnswerOptions } from './AskUserAnswerOptions'
import { AskUserSummaryCard, type AskUserHistory } from './AskUserSummaryCard'
import type { ChatDisclosure } from './useChatDisclosures'

type Props = {
  ask: MuseAskCard
  disabled?: boolean
  submitting?: boolean
  cancelling?: boolean
  onCancel?: () => void
  onSubmit?: (answers: MuseAnswers) => void
}

// 管理同一问询的草稿，只有原动作提交回答受理后才将答案交给摘要。
export function AskUserQuestionsCard({ history, disclosure, ...props }: Props & { history?: AskUserHistory; disclosure?: ChatDisclosure }) {
  const { ask } = props
  const [answers, setAnswers] = useState<MuseAnswers>(() => ({ ...ask.answers }))
  const [source, setSource] = useState({ actionId: history ? null : ask.action_id, prefill: ask.answers })
  // 换动作时重置，只在预填数据更新时合并。新消息发送失败返回表单时，旧预填值不能覆盖用户改答。
  if (!history && (source.actionId !== ask.action_id || source.prefill !== ask.answers)) {
    setSource({ actionId: ask.action_id, prefill: ask.answers })
    setAnswers(source.actionId === ask.action_id ? mergeAskPrefill(answers, source.prefill, ask.answers) : { ...ask.answers })
  }
  if (history) return <AskUserSummaryCard ask={ask} history={history} disclosure={disclosure}
    fromForm={Boolean(source.actionId) && ask.status !== 'answered'}
    submittedAnswers={history === 'submitted' && source.actionId === ask.action_id ? answers : undefined} />
  return <AskUserForm key={ask.action_id} {...props} answers={answers} setAnswers={setAnswers} />
}

// 逐题维护选项和自填内容，允许重复跳过，按操作权限与锁定状态控制翻题、取消及整卡提交。
function AskUserForm({ ask, answers, setAnswers, disabled, submitting, cancelling, onCancel, onSubmit }: Props & {
  answers: MuseAnswers
  setAnswers: Dispatch<SetStateAction<MuseAnswers>>
}) {
  const [index, setIndex] = useState(0)
  const [error, setError] = useState('')
  const [custom, setCustom] = useState<Record<string, string>>({})
  const [customActive, setCustomActive] = useState<Record<string, boolean>>({})
  const formId = useId()
  const question = ask.questions[Math.min(index, ask.questions.length - 1)]
  const hasNext = index < ask.questions.length - 1
  const locked = Boolean(disabled || submitting || cancelling)
  const answer = question ? answers[question.id] : undefined

  // 单选改选或跳过时清除当前题的自填草稿，避免返回时仍显示旧内容。
  const clearCustom = () => {
    setCustom(previous => ({ ...previous, [question.id]: '' }))
    setCustomActive(previous => ({ ...previous, [question.id]: false }))
  }

  // 单选替换答案，多选切换当前值；手选不会自动翻页或发送请求。
  const choose = (value: string) => {
    if (!question || locked) return
    const values = typeof answer === 'string' ? answer.split(', ') : []
    const next = question.multi_select
      ? values.includes(value) ? values.filter(item => item !== value) : [...values, value]
      : [value]
    setAnswers(previous => {
      const updated = { ...previous }
      if (next.length) updated[question.id] = next.join(', ')
      else delete updated[question.id]
      return updated
    })
    if (!question.multi_select) clearCustom()
    setError('')
  }

  // 自填保持原文；单选进入空的“其他”时撤销旧选项，多选保留既有选择。
  const editCustom = (text: string) => {
    if (!question || locked) return
    const selected = question.multi_select && typeof answer === 'string'
      ? question.options.filter(option => answer.split(', ').includes(option.value)).map(option => option.value) : []
    const value = [...selected, ...(text.trim() ? [text] : [])].join(', ')
    setCustom(previous => ({ ...previous, [question.id]: text }))
    setCustomActive(previous => ({ ...previous, [question.id]: true }))
    setAnswers(previous => {
      const updated = { ...previous }
      if (value) updated[question.id] = value
      else delete updated[question.id]
      return updated
    })
    setError('')
  }

  // 显式跳过只在草稿中记录 null，末题留在当前页等待用户确认提交。
  const skip = () => {
    if (!question || locked) return
    setAnswers(previous => ({ ...previous, [question.id]: null }))
    clearCustom()
    setError('')
    if (hasNext) setIndex(index + 1)
  }

  // 当前题已回答或跳过才可继续，末题统一校验整卡并定位漏答题。
  const advance = () => {
    if (!question || locked) return
    if (answer === undefined) { setError('请回答或跳过当前问题'); return }
    if (hasNext) { setIndex(index + 1); setError(''); return }
    const problem = validateAskAnswers(ask, answers)
    if (problem) {
      setError(problem)
      const missing = ask.questions.findIndex(item => !(item.id in answers))
      if (missing >= 0) setIndex(missing)
      return
    }
    onSubmit?.(answers)
  }

  if (!question) return null
  const savedCustom = typeof answer !== 'string' ? '' : question.multi_select
    ? answer.split(', ').filter(value => !question.options.some(option => option.value === value)).join(', ')
    : question.options.some(option => option.value === answer) ? '' : answer
  const customValue = custom[question.id] ?? savedCustom
  const customSelected = customActive[question.id] ?? Boolean(savedCustom)

  return <section className="my-3 rounded-2xl border border-[#e1e4ef] bg-white px-3.5 py-3 font-sans" aria-label="待回答问题" aria-busy={submitting || cancelling || undefined}>
    <header className="mb-2 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h3 id={formId} className="text-[13px] leading-5 font-semibold">{question.question}</h3>
        {question.description ? <p className="mt-1 text-xs text-muted-foreground">{question.description}</p> : null}
      </div>
      <span className="shrink-0 rounded-full bg-[#f1ebff] px-2 py-0.5 text-[11px] leading-4 font-medium text-[#8b5cf6]" aria-live="polite">{index + 1} / {ask.questions.length}</span>
    </header>
    <AskUserAnswerOptions question={question} answer={answer} customValue={customValue} customSelected={customSelected}
      disabled={locked} labelledBy={formId} onSelect={choose} onCustomFocus={() => editCustom(customValue)} onCustomChange={editCustom} />
    {error ? <p role="alert" className="mt-2 text-xs text-destructive">{error}</p> : null}
    <footer className="mt-3 flex items-center gap-2 border-t border-[#e8eaf1] pt-2">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        {index > 0 ? <Button size="icon-xs" variant="ghost" aria-label="上一题" disabled={locked}
          onClick={() => { setIndex(index - 1); setError('') }}><IconChevronLeft aria-hidden /></Button> : null}
        <ol className="flex flex-wrap items-center gap-1" aria-label="问题进度">
          {ask.questions.map((item, position) => <li key={item.id} aria-current={position === index ? 'step' : undefined}
            className={position === index ? 'h-1 w-2.5 rounded-full bg-[#8b5cf6]' : 'size-1 rounded-full bg-[#dce0e9]'}>
            <span className="sr-only">第 {position + 1} 题</span>
          </li>)}
        </ol>
      </div>
      {onCancel ? <Button size="sm" variant="ghost" className="px-2 text-xs text-slate-500" disabled={locked} loading={cancelling} onClick={onCancel}>取消</Button> : null}
      {onSubmit ? <Button size="sm" variant="ghost" className="px-2 text-xs text-slate-500" disabled={locked} onClick={skip}>跳过</Button> : null}
      {/* 切题禁用时渐变立即消失，常态与悬停共用浅灰底色，避免露出默认按钮的蓝色过渡。 */}
      {onSubmit ? <Button size="sm" disabled={locked || answer === undefined} loading={submitting} onClick={advance}
        className="rounded-lg bg-[#f7f8fa] bg-linear-to-r from-[#ff4f87] to-[#ff876e] text-xs text-white [--ring:#ff4f87] hover:bg-[#f7f8fa] disabled:bg-none disabled:text-[#c8ced8] disabled:opacity-100">{hasNext ? '下一题' : '提交回答'}</Button> : null}
    </footer>
  </section>
}
