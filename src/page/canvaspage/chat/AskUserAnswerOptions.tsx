// 问询卡的选项与行内自填区；只负责展示和输入，不改变整卡提交协议。
import { Button } from '@/components/AppButton'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import type { MuseQuestion } from '@/api/museChatProtocol'

type Props = {
  question: MuseQuestion
  answer: string | null | undefined
  customValue: string
  customSelected: boolean
  disabled: boolean
  labelledBy: string
  onSelect: (value: string) => void
  onCustomFocus: () => void
  onCustomChange: (value: string) => void
}

// 选项同排显示服务端 label 和 value，超宽时省略展示但保留完整提交值；自填禁用历史补全并提交原文。
export function AskUserAnswerOptions({ question, answer, customValue, customSelected, disabled, labelledBy,
  onSelect, onCustomFocus, onCustomChange }: Props) {
  if (!question.options.length) return <Textarea aria-label="自填答案" aria-labelledby={labelledBy} autoComplete="off"
    placeholder="请输入你的回答" value={customValue} disabled={disabled}
    onChange={event => onCustomChange(event.target.value)} className="min-h-20 resize-none text-[13px]" />

  return <div className="space-y-0.5" role="group" aria-labelledby={labelledBy}>
    {question.options.map((option, number) => {
      const selected = typeof answer === 'string' && (question.multi_select
        ? answer.split(', ').includes(option.value) : answer === option.value)
      return <Button key={option.value} variant="ghost" disabled={disabled} aria-pressed={selected}
        className="h-auto min-h-8 w-full justify-start gap-2 rounded-lg border border-transparent px-2 py-1.5 text-left text-xs leading-5 whitespace-normal hover:bg-[#f8f7fc] aria-pressed:border-[#d9caff] aria-pressed:bg-[#f3efff] aria-pressed:text-foreground"
        onClick={() => onSelect(option.value)}>
        <span aria-hidden className={selected
          ? 'flex size-[18px] shrink-0 items-center justify-center rounded-[5px] bg-[#8b5cf6] text-xs font-medium text-white'
          : 'flex size-[18px] shrink-0 items-center justify-center rounded-[5px] bg-slate-100 text-xs font-medium text-slate-600'}>{number + 1}</span>
        <span className="min-w-0 truncate" title={option.value}>
          <span className="font-medium">{option.label}</span>
          {option.recommended ? <span className="ml-2 text-[11px] font-normal text-violet-500">推荐</span> : null}
          <span className="ml-2 font-normal text-slate-500">{option.value}</span>
        </span>
      </Button>
    })}
    {/* 自填行与选项按钮统一整行禁用透明度，输入框不再重复淡化。 */}
    <label data-selected={customSelected} data-disabled={disabled} className="flex min-h-8 cursor-text items-center gap-2 rounded-lg border border-transparent px-2 py-1 text-xs leading-5 hover:bg-[#f8f7fc] focus-within:border-[#d9caff] focus-within:bg-[#f3efff] data-[selected=true]:border-[#d9caff] data-[selected=true]:bg-[#f3efff] data-[disabled=true]:opacity-50">
      <span aria-hidden className={customSelected
        ? 'flex size-[18px] shrink-0 items-center justify-center rounded-[5px] bg-[#8b5cf6] text-xs font-medium text-white'
        : 'flex size-[18px] shrink-0 items-center justify-center rounded-[5px] bg-slate-100 text-xs font-medium text-slate-600'}>{question.options.length + 1}</span>
      <span className="shrink-0 font-medium">其他</span>
      <Input aria-label="自填答案" autoComplete="off" placeholder="自己填写" value={customValue} disabled={disabled}
        onFocus={onCustomFocus} onChange={event => onCustomChange(event.target.value)}
        className="h-5 flex-1 rounded-none border-0 bg-transparent p-0 text-xs leading-5 shadow-none placeholder:text-slate-500 focus-visible:ring-0 disabled:bg-transparent disabled:opacity-100 md:text-xs" />
    </label>
  </div>
}
