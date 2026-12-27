// 统一提取提交、重试和查询异常，仅用于浏览器展示，不写入服务端任务状态。
export type GenerationErrorDetail = { code?: string | number; message: string; phase: 'submit' | 'retry' | 'query'; beforeRequest?: true }

// 保留接口错误码与消息；网络异常没有业务码时不补造错误码。
export function generationErrorDetail(error: unknown, phase: GenerationErrorDetail['phase']): GenerationErrorDetail {
  const detail = error && typeof error === 'object' ? error as Record<string, unknown> : null
  return {
    ...(typeof detail?.code === 'string' || typeof detail?.code === 'number' ? { code: detail.code } : {}),
    message: typeof detail?.message === 'string' && detail.message.trim() ? detail.message
      : typeof error === 'string' && error.trim() ? error : '请求失败',
    phase,
  }
}
