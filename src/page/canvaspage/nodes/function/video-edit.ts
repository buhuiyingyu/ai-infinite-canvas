// 视频编辑动作创建引用原视频的下游卡片，并进入编辑模式。
import { useRFStore } from '@/stores/canvasStore'
import type { NodeActionModule } from './types'

export const videoEditAction: NodeActionModule = {
  // 读取最新画布状态创建下游；只读入口不修改节点。
  execute({ nodeId, viewOnly }) {
    if (viewOnly) return
    useRFStore.getState().createVideoDownstream(nodeId, 'video_edit')
  },
}
