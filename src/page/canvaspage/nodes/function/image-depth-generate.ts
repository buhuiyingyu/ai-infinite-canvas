import { useUIStore } from '@/stores/uiStore'
import { toast } from '@/components/toast'
import type { UsePoseEditorOptions } from '@/page/canvaspage/nodes/function/image-edit-types'
import { isRemoteUrl } from '@/page/canvaspage/nodes/taskNode/utils'
import { extractTextFromTaskResult, tryParseJsonLike } from '@/page/canvaspage/nodes/taskNodeHelpers'
import { runPublicTask } from '@/api/tasks'
import React from 'react'

export type UseImageDepthGenerateOptions = {
  activeBaseImageUrl: string
  setDepthLoading: React.Dispatch<React.SetStateAction<boolean>>
  setDepthError: React.Dispatch<React.SetStateAction<string | null>>
  options: UsePoseEditorOptions
  setDepthPrompt: React.Dispatch<React.SetStateAction<string>>
}

export function useImageDepthGenerate(bindings: UseImageDepthGenerateOptions) {
  const { activeBaseImageUrl, setDepthLoading, setDepthError, options, setDepthPrompt } = bindings
  return React.useCallback(async () => {
    if (!isRemoteUrl(activeBaseImageUrl)) {
      toast('请先上传主图到可访问的链接再进行深度调整', 'error')
      return
    }
    setDepthLoading(true)
    setDepthError(null)
    try {
      const ui = useUIStore.getState()
      const persist = ui.assetPersistenceEnabled
      const taskRes = await runPublicTask({
        request: {
          kind: 'image_to_prompt',
          prompt: '请从输入图像中智能、全面地提取视觉风格信息，并将结果以严格有效的 JSON 格式输出。字段数量不做限制，可根据图像特征灵活增减，但需保持结构清晰、语义明确、分类合理。以下为建议的通用结构，请在此基础上根据实际情况动态调整、增删字段。',
          extras: {
            imageUrl: activeBaseImageUrl,
            nodeId: options.nodeId,
            persistAssets: persist,
          },
        },
      })
      const task = taskRes.result
      const rawText = extractTextFromTaskResult(task)
      const parsed = tryParseJsonLike(rawText)
      const baseText = parsed ? JSON.stringify(parsed, null, 2) : (rawText || '')
      if (!baseText.trim()) {
        throw new Error('未返回可用的 JSON 数据')
      }
      const refinePrompt = parsed
        ? [
          '请将下面的 JSON 进行更细维度的拆分与归类，保持严格有效的 JSON 输出。',
          '字段数量不做限制，但要结构清晰、语义明确、分类合理。',
          '只输出 JSON，不要额外文字或代码块。',
          '原始 JSON：',
          baseText,
        ].join('\n')
        : [
          '请将下面的描述转换为结构化的 JSON（严格有效）。',
          '字段数量不做限制，但要结构清晰、语义明确、分类合理。',
          '只输出 JSON，不要额外文字或代码块。',
          '原始描述：',
          baseText,
        ].join('\n')

      const refineRes = await runPublicTask({
        request: {
          kind: 'prompt_refine',
          prompt: refinePrompt,
          extras: {
            nodeId: options.nodeId,
            persistAssets: persist,
          },
        },
      })
      const refinedText = extractTextFromTaskResult(refineRes.result)
      const refinedParsed = tryParseJsonLike(refinedText)
      const nextText = refinedParsed ? JSON.stringify(refinedParsed, null, 2) : baseText
      setDepthPrompt(nextText)
    } catch (err: any) {
      const message = err?.message || '深度调整失败'
      setDepthError(message)
      toast(message, 'error')
    } finally {
      setDepthLoading(false)
    }
  }, [activeBaseImageUrl, options.nodeId])
}
