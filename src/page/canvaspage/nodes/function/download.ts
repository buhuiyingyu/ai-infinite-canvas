// 将当前素材的名称、格式和原链接交给公共下载流程。
import { toast } from '@/components/toast'
import { downloadMedia } from '@/page/components/assets/downloadMedia'
import type { NodeActionModule } from './types'

export const downloadAction: NodeActionModule = {
  // 下载当前结果，使用素材自身的名称，等待浏览器接管后再释放下载防重锁。
  async execute(context) {
    const media = context.getMedia()
    if (!media) {
      toast('素材地址异常，无法下载', 'warning')
      return
    }
    await downloadMedia({ url: media.url, name: media.name, fileFormat: media.details?.file_format })
  },
}

