// 区分节点已写入后的回读异常与写入失败，诊断信息只用于当前页面。
export class CanvasReadbackError extends Error {
  // 保留原始错误供判断请求状态，记录本次已写入的操作和卡片身份，不能据此重放写入。
  constructor(readonly cause: unknown, readonly operationId: string, readonly nodeIds: string[]) {
    const reason = cause instanceof Error ? cause.message.trim() : ''
    super('节点已保存，但画布同步失败' + (reason ? '。' + reason : ''))
  }
}
