// 定义普通节点和组选区按钮执行模块共用的运行态类型。
import type { ComponentType, MouseEventHandler, ReactNode } from 'react';
import type { Node as FlowNode } from '@xyflow/react'

export type ToolbarActionBase = {
  id: string
  label: string
  activeLabel?: string
  icon?: string
  display?: 'icon' | 'icon-label'
  dividerBefore?: boolean
}
// type 枚举值：action 是绑定 handlerFile 的可执行叶子按钮；menu 是包含 items 的下拉菜单容器，子项仍为 action。
export type ToolbarLeafAction<Handler> = ToolbarActionBase & { type: 'action'; handlerFile: Handler }
export type ToolbarAction<Handler> = ToolbarLeafAction<Handler> | (ToolbarActionBase & { type: 'menu'; items: ToolbarLeafAction<Handler>[] })
export type MediaTarget = import('@/page/assetpage/components/previewMedia').MediaPreview
export type NodeActionContext = {
  nodeId: string
  viewOnly: boolean
  getMedia: () => MediaTarget | null
  run?: {
    prompt: string
    isPlainTextNode: boolean
    hasImage: boolean
    buildFeaturePatch: (prompt: string) => Record<string, unknown>
    setPrompt: (prompt: string) => void
    runSelected: () => void
  }
  reverse?: {
    imageUrl: string
    setPrompt: (prompt: string) => void
    setLoading: (loading: boolean) => void
  }
  // 连接编辑器界面和独立动作文件导出的处理器；组件不在这些回调内实现业务流程。
  commands?: Partial<Record<'imageEdit' | 'cameraAngle' | 'lightingEdit' | 'videoFrames' | 'editText' | 'openTextEditor' | 'openGenerationPanel', () => void | Promise<void>>>
  openHistory?: () => void
  openPromptSamples?: () => void
}
export type NodeActionModule = {
  execute?: (context: NodeActionContext, action: Pick<ToolbarActionBase, 'id'>) => void | Promise<void>
  onMouseDown?: MouseEventHandler<HTMLButtonElement>
  // 提示词等按钮自行维护弹窗；promptKind 仅区分主体描述文案，不属于节点协议。
  Toolbar?: ComponentType<{ prompt?: string; promptKind?: 'description'; label?: string; icon?: ReactNode; display?: 'icon' | 'icon-label'; disabled?: boolean }>
}

export type GroupWorkflowDialogState = {
  mode: 'asset' | 'template'
  groupId: string
  initialName: string
  previewUrl: string | null
}

export type GroupSelectionActionContext = {
  selectedGroupIds: readonly string[]
  collectGroupSubgraph: (groupId: string) => { nodes: FlowNode[]; groupLabel: string } | null
  resolveSubgraphPreviewImageUrl: (nodes: readonly FlowNode[]) => string | null
  openWorkflowNameDialog: (state: GroupWorkflowDialogState) => void
}

export type GroupLayoutScope = { groupId: string } | null

// 组选区动作在点击时读取最新画布状态，避免展示后选区变化导致执行旧目标。
export type GroupSelectionRuntimeContext = GroupSelectionActionContext & {
  canSaveSelectedGroupWorkflow: boolean
  projectId?: string | null
  layoutScope: GroupLayoutScope
  runningGroupId: string | null
  setRunningGroupId: (id: string | null) => void
}

export type GroupSelectionActionModule = {
  execute: (context: GroupSelectionRuntimeContext) => void | Promise<void>
}
