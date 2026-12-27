// 在当前消息列表内共享只读审核索引；不同会话和独立列表不共用状态。
import { createContext } from 'react'
import type { ChatAssetAuditIndex } from './chatAssetAuditDisplay'

export const ChatAssetAuditContext = createContext<ChatAssetAuditIndex | null>(null)
