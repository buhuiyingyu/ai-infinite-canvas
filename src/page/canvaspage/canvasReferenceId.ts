// 统一校验正式素材引用的画布节点身份，上传中的临时键不进入此边界。

// 保留服务端 ID 原值，拒绝缺失、纯空白及非字符串，避免不同来源被隐式合并。
export function requireReferenceNodeId(id: unknown): string {
  if (id == null || (typeof id === 'string' && !id.trim())) throw new Error('参考素材缺少节点 ID')
  if (typeof id !== 'string') throw new Error('参考素材节点 ID 格式错误')
  return id
}

// 正式节点可省略素材数组，同一节点在多个业务槽位中出现时逐项校验。
export function assertMediaInputIds(refs: unknown): void {
  if (refs === undefined) return
  if (!Array.isArray(refs)) throw new Error('参考素材必须是数组')
  for (const ref of refs) requireReferenceNodeId(ref?.id)
}
