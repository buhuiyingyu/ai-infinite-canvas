import { useUIStore } from '@/stores/uiStore'
import { toast } from '@/components/toast'
import { runPublicTask } from '@/api/tasks'
import { DEFAULT_REVERSE_PROMPT_INSTRUCTION } from '../../constants'
import { useRFStore } from '@/stores/canvasStore'
import { REMOTE_IMAGE_URL_REGEX } from '../taskNode/utils'
import { extractTextFromTaskResult } from '../taskNodeHelpers'
import type { NodeActionModule } from './types'

export const reverseAction: NodeActionModule = {
  // 仅反推已有托管图片，本地地址必须先通过统一上传成功，接口异常不补传或兜底。
  async execute(context) {
    const options = context.reverse
    if (!options) throw new Error('当前节点不支持反推提示词')
    const targetUrl = options.imageUrl.trim()
    if (!targetUrl) {
      toast('请先上传或生成图片', 'error')
      return
    }

    try {
      options.setLoading(true)
      const ui = useUIStore.getState()
      if (!REMOTE_IMAGE_URL_REGEX.test(targetUrl)) throw new Error('请先通过上传接口获取可访问的图片地址')
      const persist = ui.assetPersistenceEnabled
      const taskRes = await runPublicTask({
        request: {
          kind: 'image_to_prompt',
          prompt: DEFAULT_REVERSE_PROMPT_INSTRUCTION,
          extras: {
            imageUrl: targetUrl,
            nodeId: context.nodeId,
            persistAssets: persist,
          },
        },
      })
      const nextPrompt = extractTextFromTaskResult(taskRes.result)
      if (nextPrompt) {
        options.setPrompt(nextPrompt)
        useRFStore.getState().updateNodeData(context.nodeId, { prompt: nextPrompt })
        toast('已根据图片生成提示词', 'success')
      } else {
        toast('模型未返回提示词，请稍后重试', 'error')
      }
    } catch (error: unknown) {
      const message = error && typeof error === 'object' && 'message' in error && typeof error.message === 'string' ? error.message : '反推提示词失败'
      toast(message, 'error')
    } finally {
      options.setLoading(false)
    }
  },
}
