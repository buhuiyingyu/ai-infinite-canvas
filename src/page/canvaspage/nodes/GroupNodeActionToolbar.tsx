// 单组、多组与节点多选共用工具条，各自优先展示接口配置，缺少可用配置时展示默认动作。
import { useContext } from 'react'
import { NodeToolbar, Position } from '@xyflow/react'
import { useCanvasModelCatalogStore } from '@/stores/canvasModelCatalogStore'
import { useUIStore } from '@/stores/uiStore'
import { resolveCanvasToolbarItems } from '../canvasConfigRuntime'
import { GraphActionToolbar } from './GraphActionToolbar'
import { GroupActionExecutorContext } from './GroupActionExecutorContext'
import { resolveGroupToolbarActions } from './action/resolve'
import { getNodeToolbarOffset } from './nodeToolbarLayout'

type Props = { mode: 'selection'; slot: 'nodes' | 'groups'; canGroup: boolean } | {
  mode: 'group'
  nodeId: string
  selected: boolean
  dragging: boolean
  zoom: number
}

// 根据当前选区解析按钮，接口与默认按钮共用工具条定位、只读状态及点击分发。
export function GroupNodeActionToolbar(props: Props) {
  const executor = useContext(GroupActionExecutorContext)
  const config = useCanvasModelCatalogStore(state => state.config)
  const viewOnly = useUIStore(state => state.viewOnly)
  if (!executor) return null
  if (props.mode === 'group' && (!props.selected || props.dragging || executor.selectedGroupId !== props.nodeId)) return null

  const slot = props.mode === 'group' ? 'single_group' : props.slot
  const items = config?.actions?.length ? resolveCanvasToolbarItems(config.selection_slots?.[slot] ?? [], config, 'group') : []
  const actions = resolveGroupToolbarActions(items, slot, props.mode === 'selection' && props.canGroup)
  if (!actions.length) return null
  const running = props.mode === 'group' && executor.runningGroupId === props.nodeId
  const toolbar = <GraphActionToolbar
    actions={actions}
    activeActionId={running ? 'run_selected_group' : undefined}
    getActionState={action => ({ loading: action.id === 'run_selected_group' && running })}
    viewOnly={viewOnly}
    onAction={executor.execute}
  />
  if (props.mode === 'selection') return toolbar
  return <NodeToolbar position={Position.Top} align="center" offset={getNodeToolbarOffset(props.zoom, 'group')} className="z-20">
    {toolbar}
  </NodeToolbar>
}
