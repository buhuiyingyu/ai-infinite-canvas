import type { PromptSampleDto } from '@/api/types'
import React from 'react'
import type { NodeActionModule } from './types'

export const promptSamplesAction: NodeActionModule = {
  execute(context) {
    if (!context.openPromptSamples) throw new Error('当前节点不支持提示词样例')
    context.openPromptSamples()
  },
}

export type UseApplyPromptSampleOptions = {
  updateBottomPanelPrompt: (patch: { prompt: string }) => void
  setPromptSamplesOpen: React.Dispatch<React.SetStateAction<boolean>>
}

// 使用操作区的整段替换入口，保持文本草稿、媒体绑定和 Skill 定位同步。
export function useApplyPromptSample(options: UseApplyPromptSampleOptions) {
  const { updateBottomPanelPrompt, setPromptSamplesOpen } = options
  return React.useCallback((sample: PromptSampleDto) => {
    if (!sample?.prompt) return
    updateBottomPanelPrompt({ prompt: sample.prompt })
    setPromptSamplesOpen(false)
  }, [updateBottomPanelPrompt, setPromptSamplesOpen])
}
