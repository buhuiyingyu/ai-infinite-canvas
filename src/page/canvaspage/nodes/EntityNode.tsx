// 展示主体卡片并将配置的工具栏、Try 和有向连线能力绑定到当前 Entity 节点。
import { NodeToolbar, Position, useStore, type NodeProps } from '@xyflow/react'
import { getNodeToolbarOffset } from './nodeToolbarLayout'
import { EntityImages } from '../components/EntityImages'
import { useUIStore } from '@/stores/uiStore'
import { useCanvasModelCatalogStore } from '@/stores/canvasModelCatalogStore'
import { resolveCanvasToolbarItems } from '../canvasConfigRuntime'
import { shouldHideNonGenerationNodeActions } from '../canvasGenerationState'
import { readCanvasEntity, readCanvasEntityImages } from '../canvasContent'
import { resolveNodeActionList } from './action/resolve'
import { CanvasTryActions } from './CanvasTryActions'
import { GraphActionToolbar } from './GraphActionToolbar'
import { NodeShell } from './NodeShell'
import { getNodeRenderMetrics } from '../nodeSizes'
import { createNodeActionContext } from './function/context'
import { dispatchNodeAction } from './function/dispatch'
import type { NodeActionModule, ToolbarLeafAction } from './function/types'
import { TaskNodeHandles } from './taskNode/components/TaskNodeHandles'

const categoryLabels: Record<string, string> = { role: '角色', character: '角色', prop: '产品与道具', scene: '场景' }

// 按 results 展示主体并绑定已注册的节点动作，保留主体不提供工具栏预览的限制。
export default function EntityNode({ id, data, selected, dragging, isConnectable }: Pick<NodeProps, 'id' | 'data' | 'selected' | 'dragging' | 'isConnectable'>) {
  const zoom = useStore(state => state.transform[2])
  const entity = readCanvasEntity(data)
  const images = readCanvasEntityImages(data)
  const label = data.label as string
  const category = entity.function_type ? categoryLabels[entity.function_type] : undefined
  const displayName = `@${label}${category ? ` · ${category}` : ''}`
  const config = useCanvasModelCatalogStore(state => state.config)
  const viewOnly = useUIStore(state => state.viewOnly)
  const type = config?.node_types.find(item => item.id === 'entity')
  const actions = config && type ? resolveNodeActionList(resolveCanvasToolbarItems(type.slots.toolbar, config, 'node').filter(action => action.id !== 'preview')) : []
  const hideNonGenerationActions = shouldHideNonGenerationNodeActions(data)

  // 点击时重新读取 Store 中的节点、权限和媒体，避免在旧选区上执行动作。
  const execute = (action: ToolbarLeafAction<NodeActionModule>) => {
    void dispatchNodeAction(createNodeActionContext(id), action)
  }

  return <div className="relative [&_[data-entity-views]>div]:transition-shadow [&_[data-entity-views]>div]:duration-150 [&_[data-entity-views]>div:hover]:shadow-[0_6px_18px_rgba(15,23,42,0.18)] motion-reduce:[&_[data-entity-views]>div]:transition-none" style={{ width: getNodeRenderMetrics({ kind: 'entity' }).w }}>
    <NodeShell selected={selected} className="min-h-28 gap-2 rounded-[14px] border-dashed border-[rgba(123,91,255,0.4)] bg-[rgba(123,91,255,0.035)] p-2 pt-[18px] data-[selected=false]:hover:border-[rgba(123,91,255,0.62)] data-[selected=false]:hover:bg-[rgba(123,91,255,0.1)] data-[selected=true]:border-[rgba(123,91,255,0.95)] data-[selected=true]:bg-[rgba(123,91,255,0.14)] data-[selected=true]:shadow-[0_0_0_3px_rgba(123,91,255,0.14)]">
    <div data-entity-name title={displayName} className="absolute left-2 top-0 z-10 max-w-[calc(100%-16px)] -translate-y-1/2 truncate rounded-full bg-[#7b5bff] px-2 text-[11px] font-semibold leading-5 text-white shadow-[0_2px_5px_rgba(123,91,255,0.22)]">{displayName}</div>
    <EntityImages images={images} name={label} functionType={entity.function_type} />
    <TaskNodeHandles kind="entity" isConnectable={isConnectable && !viewOnly} />
    {!hideNonGenerationActions && selected && !dragging && data.status !== 'queued' && data.status !== 'running' && actions.length > 0 && <NodeToolbar position={Position.Top} offset={getNodeToolbarOffset(zoom, 'entity')}>
      <GraphActionToolbar actions={actions} viewOnly={viewOnly} prompt={entity.description ?? undefined} promptKind="description" onAction={execute}
        getActionState={action => {
          if (action.id === 'download') return { reason: '主体视图缺少文件名' }
          if (action.type === 'action' && !action.handlerFile.execute && !action.handlerFile.Toolbar) return { reason: '此操作尚未接入' }
          return {}
        }} />
    </NodeToolbar>}
    <CanvasTryActions nodeId={id} kind="entity" viewOnly={viewOnly} hidden={hideNonGenerationActions} onExecute={execute} />
    </NodeShell>
  </div>
}
