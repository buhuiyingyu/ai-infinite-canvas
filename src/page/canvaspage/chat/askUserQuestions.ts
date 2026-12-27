// 普通问询的本地答案与提交规则；null 表示明确跳过，缺键表示尚未决定。
import type { MuseAskCard, MuseAnswers, MuseQuestion } from '@/api/museChatProtocol'

// 同一问询重新加载时只合并变化的预填值，避免重复快照在发送失败后覆盖用户改答。
export function mergeAskPrefill(answers: MuseAnswers, previous?: MuseAnswers, current?: MuseAnswers): MuseAnswers {
  const updated = { ...answers }
  for (const [id, value] of Object.entries(current ?? {})) {
    if (previous?.[id] !== value) updated[id] = value
  }
  return updated
}

// 恢复标签只做精确匹配；自填答案保留原文，不能猜测对应选项。
export function displayQuestionAnswer(question: MuseQuestion, answer: string | null): string {
  if (answer === null) return '已跳过'
  const option = question.options.find(item => item.value === answer)
  if (option) return option.label
  if (!question.multi_select) return answer
  const labels = answer.split(', ').map(value => question.options.find(item => item.value === value)?.label)
  return labels.every(Boolean) ? labels.join('、') : answer
}
// 提交前校验整卡完整性，接受用户主动跳过或服务端已保存的 null，不为未答题补值。
export function validateAskAnswers(ask: MuseAskCard, answers: MuseAnswers): string | undefined {
  if (!ask.questions.length || Object.keys(answers).some(id => !ask.questions.some(question => question.id === id))) return '答案题号与当前问题不一致'
  if (ask.questions.some(question => !(question.id in answers))) return '请回答或跳过每道问题'
  if (Object.values(answers).some(value => value !== null && (!value.trim() || value.length > 1000))) return '每题请填写非空答案，且不超过 1000 个字符'
  return undefined
}
