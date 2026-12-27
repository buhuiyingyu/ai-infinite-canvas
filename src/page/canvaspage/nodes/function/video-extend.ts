// 视频延长动作创建引用原视频的下游卡片；动作 ID 与模型能力键不同。
import { useRFStore } from '@/stores/canvasStore'
import type { NodeActionModule } from './types'

export const videoExtendAction: NodeActionModule = {
  // 将 video_extend 动作映射到模型目录的 video_extension 能力。
  execute({ nodeId, viewOnly }) {
    if (viewOnly) return
    useRFStore.getState().createVideoDownstream(nodeId, 'video_extension')
  },
}
