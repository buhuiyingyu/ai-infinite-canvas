import { useUIStore } from '@/stores/uiStore'
import { toast } from '@/components/toast'
import type { NodeActionModule } from './types'

export const previewAction: NodeActionModule = {
  // 打开主结果或指定历史视频，保留该素材的名称和详情供下载使用。
  execute(context) {
    const media = context.getMedia()
    if (!media) {
      toast('素材缺少 httpUrl，无法预览', 'warning')
      return
    }
    useUIStore.getState().openPreview(media)
  },
}
