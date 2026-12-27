// 解析节点和选区工具条，优先保留接口顺序和展示字段。
import type { CanvasConfigData } from '@/api/canvasConfig'
import type { GraphNodeAction } from '../../graphDocument'
import type { NodeActionModule, ToolbarLeafAction } from '../function/types'
import { nodeActionList, resolveGroupActions, warnUnregisteredAction } from './action'

// 默认项只提供展示信息，执行模块仍从组动作注册表取得。
const defaultGroupItems: GraphNodeAction[] = [
  { id: 'add_group_to_chat', label: '添加到会话框', icon: 'message-circle-plus', dividerBefore: false },
  { id: 'group_selection', label: '打组', icon: 'layout-grid-add', dividerBefore: false },
  { id: 'ungroup_node', label: '解组', icon: 'layers-difference', dividerBefore: false },
]

// 当前槽位没有适用且已注册的动作时才整组回退，避免向有效配置追加重复或未指定的按钮。
export function resolveGroupToolbarActions(items: GraphNodeAction[], slot: keyof CanvasConfigData['selection_slots'], canGroup: boolean) {
  // 多组只保留一个会话入口，即使旧配置包含批量操作或重复项。
  if (slot === 'groups') {
    const chat = items.find(item => item.id === 'add_group_to_chat') ?? defaultGroupItems[0]
    return resolveGroupActions([{ ...chat, dividerBefore: false }])
  }
  // 接口项和默认项共用选区限制，已入组成员不能重复打组。
  const allowed = (item: GraphNodeAction) => {
    if (item.id === 'group_selection') return slot === 'nodes' && canGroup
    if (item.id === 'ungroup_node') return slot === 'single_group'
    return true
  }
  const actions = resolveGroupActions(items.filter(allowed))
  return actions.length ? actions : resolveGroupActions(defaultGroupItems.filter(allowed))
}

// 只跳过未注册的节点动作，已登记的占位模块仍交给对应节点处理禁用状态。
export function resolveNodeActionList(items: readonly GraphNodeAction[]): ToolbarLeafAction<NodeActionModule>[] {
  return items.flatMap(item => {
    const action = nodeActionList.find(config => config.id === item.id)
    if (!action) {
      warnUnregisteredAction('node', item.id)
      return []
    }
    return [{ ...item, type: 'action', handlerFile: action.handlerFile }]
  })
}
