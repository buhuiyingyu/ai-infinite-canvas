// 项目列表、画布加载和项目操作使用相同的错误提示规则。

// 只展示非空的 Error 消息，其他异常仍由对应入口提供提示。
export function resolveErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message.trim() ? error.message.trim() : fallback
}
