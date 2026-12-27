// 请求模型积分预估，仅省略数值 -1 的时长，其余计费参数保持原始类型并复用公共鉴权和业务错误处理。
import { requestEnvelope } from './client'
import type { CanvasModelParameterValue } from './canvasModels'

export type ModelCreditEstimateRequest = {
  modelCode: string
  values: Record<string, CanvasModelParameterValue>
  prompt: string
}

type ModelCreditEstimateResponse = {
  code: number
  msg: string
  data: { total: number }
}

// 仅在预估请求副本中省略数值 -1 的时长，返回服务端已取整的总积分；取消预估不影响生成任务。
export async function estimateModelCredits({ modelCode, ...data }: ModelCreditEstimateRequest, signal: AbortSignal): Promise<number> {
  if (data.values.duration_seconds === -1) {
    // 调用方仍保留自动时长及原请求缓存键，只复制出站参数，避免改写节点或其他请求的数据。
    data.values = { ...data.values }
    delete data.values.duration_seconds
  }
  const response = await requestEnvelope<ModelCreditEstimateResponse>({
    baseURL: '', url: `/sb-server/client/v1/model-credits/models/${encodeURIComponent(modelCode)}/estimate`,
    method: 'POST', data, signal,
  })
  return response.data.total
}
