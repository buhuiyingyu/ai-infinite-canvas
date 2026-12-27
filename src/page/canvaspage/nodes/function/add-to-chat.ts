// 将单节点、组或当前选区交给会话作为参考素材，未接入时显示提示。
import { toast } from '@/components/toast'
import type { GroupSelectionActionModule, NodeActionModule } from './types'

// 由聊天框接住（muse_canvas 会话把节点作为参考素材加入，接住时 preventDefault）；没人接住时保持原提示。
export const ADD_NODE_TO_CHAT_EVENT = 'aideaon:add-node-to-chat'

export type AddNodeToChatDetail = { nodeId: string } | { selection: true; groupIds?: readonly string[] }

// 接收端同步读取所选节点或组内直属成员，一次操作只派发一个事件。
function dispatchAddNodeToChat(detail: AddNodeToChatDetail): void {
  const handled = typeof window !== 'undefined' && !window.dispatchEvent(
    new CustomEvent(ADD_NODE_TO_CHAT_EVENT, { detail, cancelable: true }),
  )
  if (!handled) toast('添加到会话框逻辑待确认', 'info')
}

export const addToChatAction: NodeActionModule = {
  // 聊天框取消默认事件即表示已接收节点；没有接收者时保留待接入提示。
  execute(context) {
    dispatchAddNodeToChat({ nodeId: context.nodeId })
  },
}

export const addGroupToChatAction: GroupSelectionActionModule = {
  // 单组保留原始定位来源，多组选区只派发一次事件，避免逐组保存文本或重复追加。
  execute(context) {
    const { selectedGroupIds } = context
    if (selectedGroupIds.length === 1) dispatchAddNodeToChat({ nodeId: selectedGroupIds[0] })
    else dispatchAddNodeToChat({ selection: true, groupIds: selectedGroupIds })
  },
}
