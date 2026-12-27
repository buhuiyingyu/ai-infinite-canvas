import { useRFStore } from '@/stores/canvasStore'
import React from 'react'
import type { NodeActionModule } from './types'
import { submitCanvasJob } from '../../runner/canvasGeneration'

export const runAction: NodeActionModule = {
  // 用户主动运行时调用共用 Job 提交；审核与保存由发送入口统一处理。
  async execute(context) {
    const node = useRFStore.getState().nodes.find(item => item.id === context.nodeId)
    if (!node) throw new Error('节点已不存在')
    if (context.run && (node.data.poseStickmanUrl || node.data.poseMaskUrl || (Array.isArray(node.data.poseReferenceImages) && node.data.poseReferenceImages.length))) {
      useRFStore.getState().updateNodeData(context.nodeId, context.run.buildFeaturePatch(context.run.prompt))
      context.run.runSelected()
      return
    }
    const kind = node.data.kind
    if (kind !== 'text' && kind !== 'image' && kind !== 'video') throw new Error('当前节点没有已接入的生成接口')
    await submitCanvasJob(kind, context.nodeId, context.run?.prompt)
  },
}

export type UseBuildFeaturePatchOptions = { id: string; hasSampleCount: boolean; sampleCount: number }

// 运行只修改当前输入已有的提示词和显式采样数，缺少协议路径时报错，不创建输入对象。
export function useBuildFeaturePatch({ id, hasSampleCount, sampleCount }: UseBuildFeaturePatchOptions) {
  return React.useCallback((nextPrompt: string) => {
    const inputs = useRFStore.getState().nodes.find(node => node.id === id)?.data.inputs as Record<string, unknown> | undefined
    if (!inputs || !Object.prototype.hasOwnProperty.call(inputs, 'prompt')) throw new Error('节点缺少 inputs.prompt，无法执行')
    return { prompt: nextPrompt, inputs: { ...inputs, prompt: nextPrompt }, ...(hasSampleCount ? { sampleCount } : null) }
  }, [id, hasSampleCount, sampleCount])
}
