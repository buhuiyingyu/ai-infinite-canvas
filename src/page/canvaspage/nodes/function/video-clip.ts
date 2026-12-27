// 剪辑当前视频；普通上传回执按资产 ID 转为画布节点后再插入。
import { useRFStore } from '@/stores/canvasStore'
import { useUIStore } from '@/stores/uiStore'
import { convertAndAddCanvasResources } from '../../import/canvasResourceNodes'
import type { NodeActionModule } from './types'

export const videoClipAction: NodeActionModule = {
  // 记录打开剪辑器时的画布，上传等待期间切图或删除来源时取消落图。
  execute({ nodeId, getMedia }) {
    const media = getMedia()
    if (media?.kind !== 'video' || !media.url) throw new Error('当前视频缺少 httpUrl，无法剪辑')
    if (!media.name?.trim()) throw new Error('当前视频缺少文件名，无法上传剪辑结果')
    const ui = useUIStore.getState()
    const flowId = ui.currentFlow.id
    const projectId = ui.currentProject?.id
    ui.openWebCutVideoEditModal({
      nodeId,
      videoUrl: media.url,
      videoTitle: media.name,
      onApply: async ({ assetId }) => {
        const current = useUIStore.getState()
        if (current.currentFlow.id !== flowId || current.currentProject?.id !== projectId) throw new Error('画布已切换，已取消添加剪辑结果')
        await convertAndAddCanvasResources({ assetIds: [assetId] }, ([node]) => {
          const byId = new Map(useRFStore.getState().nodes.map(item => [item.id, item]))
          const source = byId.get(nodeId)
          if (source?.data.kind !== 'video') throw new Error('剪辑来源节点已失效')
          if (node.data.kind !== 'video') throw new Error('剪辑转换结果不是视频节点')
          return [{ source: nodeId, sourceHandle: 'out-video', target: node.id, targetHandle: 'in-any' }]
        }, nodeId)
      },
    })
  },
}
