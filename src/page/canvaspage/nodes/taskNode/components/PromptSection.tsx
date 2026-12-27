// 节点提示词区组合独立 Skill 标签与共用引用编辑器，协调正文回写和智能建议采纳。
import type { ComponentProps } from 'react'
import { ChatSkillToken } from '@/page/canvaspage/chat/ChatSkillToken'
import { acceptPromptSuggestion } from '../../function/prompt-edit'
import type { useNodePromptDraft } from '../useNodePromptDraft'
import { NodePromptReferenceEditor } from './NodePromptReferenceEditor'

export type MentionSuggestionItem = {
  username: string
  display_name: string
  profile_picture_url?: string | null
  source: 'asset'
  assetBinding: {
    url: string
    assetId?: string | null
    assetRefId: string
    assetName?: string | null
  }
}

type PromptSectionProps = Omit<ComponentProps<typeof NodePromptReferenceEditor>, 'onChange' | 'onAcceptSuggestion'> & {
  setPrompt: (value: string) => void
  onUpdateNodeData: ReturnType<typeof useNodePromptDraft>['updateBottomPanelPrompt']
  setPromptSuggestions: (value: string[]) => void
  markPromptUsed: (value: string) => void
}

// 仅无正文范围的 Skill 单独展示。保留输入容器，供操作区识别输入法组合事件。
export function PromptSection({
  setPrompt, onUpdateNodeData, setPromptSuggestions, markPromptUsed, ...editor
}: PromptSectionProps) {
  const { skill, readOnly, onSkillChange, placeholder } = editor
  return (
    <div className="task-node-prompt__root task-node-prompt__root--media-focus flex flex-col gap-2">
      <div className="task-node-prompt__input-wrap relative">
        {skill && !skill.range?.length && (
          <ChatSkillToken skill={skill} disabled={readOnly} onClear={() => onSkillChange?.(null)} />
        )}
        <NodePromptReferenceEditor
          {...editor}
          placeholder={readOnly ? '当前为编译后的执行提示词预览' : (placeholder || '在这里输入提示词...')}
          onChange={(value, mentions, synchronize, skillRefs) => {
            setPrompt(value)
            onUpdateNodeData({ prompt: value, mentions, synchronize, skillRefs })
          }}
          onAcceptSuggestion={value => acceptPromptSuggestion(
            value, setPrompt, onUpdateNodeData, () => setPromptSuggestions([]), markPromptUsed,
          )}
        />
      </div>
    </div>
  )
}
