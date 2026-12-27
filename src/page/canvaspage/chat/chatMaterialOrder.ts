// 维护浏览器内的加入次序，并在会话接收和发送边界统一去重、排序引用。
import type { ChatReferenceMedia } from './ChatAttachments'

let nextOrder = 0

// 在异步上传、转换或保存开始前预留序号；跨会话仅比较大小，不把序号写入节点或接口。
export function reserveChatMaterialOrder(): number {
  return nextOrder++
}

// 同一节点或附件身份只保留一项；未带序号的既有引用保留输入顺序并排在新加入项之前。
export function collectChatMaterials<T extends ChatReferenceMedia>(items: readonly T[]): T[] {
  const unique = new Map<string, T>()
  for (const item of items) {
    const identity = item.nodeId ? `node:${item.nodeId}` : `attachment:${item.key}`
    if (!unique.has(identity)) unique.set(identity, item)
  }
  return [...unique.values()].sort((a, b) => (a.addedOrder ?? -1) - (b.addedOrder ?? -1))
}
