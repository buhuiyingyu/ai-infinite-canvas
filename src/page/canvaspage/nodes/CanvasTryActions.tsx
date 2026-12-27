// 在空白节点有可展示的服务端 Try 按钮时，统一展示提示与按钮。
import React from 'react'
import { useRFStore } from '@/stores/canvasStore'
import { useCanvasModelCatalogStore } from '@/stores/canvasModelCatalogStore'
import { Button } from '@/components/AppButton'
import type { CanvasNodeTypeConfig } from '@/api/canvasConfig'
import { collectCanvasMaterials, hasCanvasNodeResult } from '../canvasGenerationState'
import { selectedCanvasResult } from '../canvasContent'
import { resolveCanvasTryActionIds } from '../canvasConfigRuntime'
import { nodeActionList } from './action/action'
import type { NodeActionModule, ToolbarLeafAction } from './function/types'
import { handleNodeWheelCapture } from './nodeWheel'
import { TablerIcon } from '@/components/TablerIcon'

// 按当前结果和配置控制整块 Try 显隐；可展示时保留底部留白、内部滚动及点击后本次挂载期间隐藏的行为。
export function CanvasTryActions({ nodeId, kind, viewOnly, hidden = false, onExecute }: {
  nodeId: string
  kind: CanvasNodeTypeConfig['id']
  viewOnly: boolean
  hidden?: boolean
  onExecute: (action: ToolbarLeafAction<NodeActionModule>) => void
}) {
  const [dismissed, setDismissed] = React.useState(false)
  const config = useCanvasModelCatalogStore(state => state.config)
  const snapshot = useRFStore(state => {
    const target = state.nodes.find(node => node.id === nodeId)
    const data = target?.data as Record<string, unknown> | undefined
    // 文本 Try 跟随节点可见正文；任务依赖仍由共用结果判断维持原有手写输入语义。
    if (!data || (data.kind === 'text' ? Boolean(selectedCanvasResult(data)?.text?.trim()) : hasCanvasNodeResult(data))) return null
    const upstream = collectCanvasMaterials(nodeId, state.nodes, state.edges).items.map(item => item.type)
    return upstream.sort().join('|')
  })
  if (dismissed || hidden || !config || snapshot === null || viewOnly) return null
  const ids = resolveCanvasTryActionIds(kind, new Set(snapshot ? snapshot.split('|') : []), config)
    .filter(id => config.actions.some(item => item.id === id && item.scope === 'node'))
  if (!ids.length) return null
  // 普通节点给上方 28% 位置的图标留出 48px 图标、8px 间隔及 20px 底距；Entity 只避让类型标签。
  const maxHeightClass = kind === 'entity' ? 'max-h-[calc(100%_-_3.5rem)]' : 'max-h-[calc(72%_-_4.75rem)]'
  return <div data-canvas-try-actions onWheelCapture={handleNodeWheelCapture} className={`absolute bottom-5 left-4 right-4 z-10 flex flex-col items-start gap-0.5 overflow-y-auto ${maxHeightClass}`} aria-label="尝试操作">
    <span className="shrink-0 pl-2 text-xs text-muted-foreground">试试：</span>
    {ids.map(id => {
      const definition = config.actions.find(item => item.id === id && item.scope === 'node')
      // 点击行为由本地 action 注册表提供，显示顺序和文案来自接口。
      const action = nodeActionList.find(item => item.id === id)
      if (!definition) return null
      return <Button key={id} type="button" size="xs" variant="ghost" className="nodrag nopan h-7 justify-start gap-3 px-2 text-xs font-normal hover:bg-transparent enabled:hover:bg-white enabled:hover:text-[#7b5bff] enabled:hover:[&_svg]:text-inherit"
        disabled={!action?.handlerFile.execute}
        title={action?.handlerFile.execute ? definition.label : `${definition.label}功能待接入`}
        onClick={event => {
          event.stopPropagation()
          if (!action?.handlerFile.execute) return
          // 点击即隐藏，不等待异步动作成功；只维护界面状态，不写入节点或保存包。
          setDismissed(true)
          onExecute({ id, type: 'action', label: definition.label, handlerFile: action.handlerFile })
        }}>
        <TablerIcon name={definition.icon} aria-hidden className="size-4 text-muted-foreground" />{definition.label}
      </Button>
    })}
  </div>
}
