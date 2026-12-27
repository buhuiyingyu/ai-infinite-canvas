import type { ComponentType } from 'react'
import type { IconProps } from '@tabler/icons-react'
import {
  IconMusic,
  IconPhoto,
  IconTypography,
  IconVideo,
} from '@tabler/icons-react'
import { Position } from '@xyflow/react'

export type TaskNodeFeature =
  | 'prompt'
  | 'anchorBinding'
  | 'image'
  | 'reversePrompt'
  | 'video'
  | 'sampleCount'
  | 'systemPrompt'
  | 'audio'
  | 'subflow'

export type TaskNodeCategory =
  | 'document'
  | 'video'
  | 'audio'
  | 'image'
  | 'generic'

export type TaskNodeKind = 'text' | 'video' | 'audio' | 'image' | 'entity'

export type TaskNodeCoreType = 'text' | 'video' | 'audio' | 'image'

export type TaskNodeHandleConfig = {
  id: string
  type: string
  position?: Position
}

export type TaskNodeHandlesConfig =
  | {
      dynamic: true
    }
  | {
      dynamic?: false
      targets?: TaskNodeHandleConfig[]
      sources?: TaskNodeHandleConfig[]
    }

export interface TaskNodeSchema {
  kind: TaskNodeKind
  category: TaskNodeCategory
  icon: ComponentType<IconProps>
  features: TaskNodeFeature[]
  handles?: TaskNodeHandlesConfig
  label?: string
}

const TARGET = Position.Left
const SOURCE = Position.Right

const SHARED_IMAGE_FEATURES: TaskNodeFeature[] = [
  'prompt',
  'systemPrompt',
  'anchorBinding',
  'image',
  'reversePrompt',
  'sampleCount',
]

const TASK_NODE_SCHEMAS: Record<TaskNodeKind, TaskNodeSchema> = {
  entity: {
    kind: 'entity', category: 'generic', icon: IconPhoto, label: '主体', features: [],
    handles: { targets: [{ id: 'in-entity', type: 'entity', position: TARGET }],
      sources: [{ id: 'out-entity', type: 'entity', position: SOURCE }] },
  },
  text: {
    kind: 'text',
    category: 'document',
    icon: IconTypography,
    label: '文本',
    features: ['prompt'],
    handles: {
      targets: [{ id: 'in-text', type: 'any', position: TARGET }],
      sources: [{ id: 'out-text', type: 'text', position: SOURCE }],
    },
  },
  image: {
    kind: 'image',
    category: 'image',
    icon: IconPhoto,
    label: '图片',
    features: SHARED_IMAGE_FEATURES,
    handles: {
      targets: [{ id: 'in-image', type: 'image', position: TARGET }],
      sources: [{ id: 'out-image', type: 'image', position: SOURCE }],
    },
  },
  video: {
    kind: 'video',
    category: 'video',
    icon: IconVideo,
    label: '视频',
    features: [
      'prompt',
      'systemPrompt',
      'video',
      'sampleCount',
    ],
    handles: {
      targets: [{ id: 'in-any', type: 'any', position: TARGET }],
      sources: [{ id: 'out-video', type: 'video', position: SOURCE }],
    },
  },
  audio: {
    kind: 'audio',
    category: 'audio',
    icon: IconMusic,
    label: '音频',
    features: ['audio'],
    handles: {
      targets: [{ id: 'in-any', type: 'any', position: TARGET }],
      sources: [{ id: 'out-audio', type: 'audio', position: SOURCE }],
    },
  },
}

// 只接受当前注册的任务节点类型，不转换历史别名。
export const normalizeTaskNodeKind = (kind?: string | null): TaskNodeKind | undefined => {
  const normalized = String(kind || '').trim()
  return Object.prototype.hasOwnProperty.call(TASK_NODE_SCHEMAS, normalized) ? normalized as TaskNodeKind : undefined
}

// 查询已注册节点的前端能力；未知类型保留明确报错，不回退为其他节点。
export const getTaskNodeSchema = (kind?: string | null): TaskNodeSchema => {
  const normalized = normalizeTaskNodeKind(kind)
  if (!normalized) throw new Error(`未注册的任务节点类型：${kind ?? ''}`)
  return TASK_NODE_SCHEMAS[normalized]
}

// 返回生成任务核心类型；主体和未注册类型均不属于核心类型。
export const getTaskNodeCoreType = (kind?: string | null): TaskNodeCoreType | undefined => {
  const normalized = normalizeTaskNodeKind(kind)
  return normalized === 'entity' ? undefined : normalized
}
