// 定义当前业务使用的共用数据类型；聊天传输类型由 museChatProtocol 推导。
import type { CanvasGraph } from '@/page/canvaspage/graphDocument'

export type FlowResponseDto = {
  id: string
  name: string
  ownerType?: string | null
  ownerId?: string | null
  data: CanvasGraph
  createdAt: string
  updatedAt: string
  // AC 查询直接保留项目对象和画布业务版本。
  projectData?: { id: string; name: string; version: number }
  version?: number
  sessionList?: Array<{ sessionId: string; name?: string }>
}

export type ProjectDto = {
  id: string
  name: string
  version?: number
  createdAt: string
  updatedAt: string
}

export type DreaminaAccountDto = {
  id: string
  ownerId: string
  label: string
  cliPath: string | null
  sessionRoot: string
  enabled: boolean
  lastHealthcheckAt: string | null
  lastLoginAt: string | null
  lastError: string | null
  meta?: unknown
  createdAt: string
  updatedAt: string
}

export type DreaminaAccountProbeDto = {
  accountId: string
  ok: boolean
  version?: string | null
  loggedIn: boolean
  creditText?: string | null
  message: string
  stdout?: string | null
  stderr?: string | null
  checkedAt: string
}

export type DreaminaProjectBindingDto = {
  id: string
  ownerId: string
  projectId: string
  accountId: string
  enabled: boolean
  defaultModelVersion?: string | null
  defaultRatio?: string | null
  defaultResolutionType?: string | null
  defaultVideoResolution?: string | null
  createdAt: string
  updatedAt: string
}

export type PromptSampleDto = {
  id: string
  scene: string
  commandType: string
  title: string
  nodeKind: 'image' | 'composeVideo'
  prompt: string
  description?: string
  inputHint?: string
  outputNote?: string
  keywords: string[]
  source?: 'official' | 'custom'
}

export type PromptSampleInput = {
  scene: string
  commandType: string
  title: string
  nodeKind: 'image' | 'composeVideo'
  prompt: string
  description?: string
  inputHint?: string
  outputNote?: string
  keywords?: string[]
}

export type MuseMode = 'image' | 'video' | 'agent'

export type MuseGenerationOptions = NonNullable<import('./museChatProtocol').MuseChatRequest['generationOptions']>

export type * from '@/api/tasks'
