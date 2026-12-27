// 提取任务错误展示文案与诊断字段，保留服务端错误详情。
export type TaskErrorDisplay = {
  enhancedMsg: string
}

export type TaskDiagnosticError = {
  message: string
  status?: number | string | null
  code?: string | number | null
  requestId?: string | null
  details?: unknown
  rawResponse?: string | null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

function readStringOrNumber(value: unknown): string | number | null {
  if (typeof value === 'string') {
    const trimmed = value.trim()
    return trimmed || null
  }
  if (typeof value === 'number' && Number.isFinite(value)) return value
  return null
}

function readString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

export function resolveTaskErrorDisplay(err: unknown, fallbackMsg: string): TaskErrorDisplay {
  const errorRecord = isRecord(err) ? err : null
  const msg = readString(errorRecord?.message) || fallbackMsg || '图像模型调用失败'
  return {
    enhancedMsg: msg,
  }
}

export function buildTaskDiagnosticError(error: unknown, fallbackMsg: string): TaskDiagnosticError {
  const { enhancedMsg } = resolveTaskErrorDisplay(error, fallbackMsg)
  if (!isRecord(error)) {
    return { message: enhancedMsg }
  }

  return {
    message: enhancedMsg,
    status: readStringOrNumber(error.status),
    code: readStringOrNumber(error.code),
    requestId: readString(error.requestId),
    details: error.details,
    rawResponse: readString(error.rawResponse),
  }
}
