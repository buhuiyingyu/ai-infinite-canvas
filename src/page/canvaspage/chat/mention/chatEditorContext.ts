// 为首页、会话和节点编辑器的 React 标签共享素材展示池与实时输入锁。
import React from 'react'
import type { ChatMaterial } from './chatMentionMaterials'

export const MaterialContext = React.createContext<{ materials: ChatMaterial[]; disabled: boolean }>({ materials: [], disabled: false })
