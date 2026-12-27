// 统一处理节点、预览与创作档案的素材下载，复用同一条通知反馈进度和结果。
import { createElement } from 'react'
import { toast, toastController } from '@/components/toast'
import { downloadUrl, resolveMediaFilename, type MediaDownloadSource } from '@/lib/download'

// 在发请求前确定文件名；无可用名称时不创建下载任务，也不点击原链接。
export async function downloadMedia(source: MediaDownloadSource): Promise<void> {
  if (!source.url.trim()) {
    toast('素材地址异常，无法下载', 'warning')
    return
  }
  const filename = resolveMediaFilename(source)
  if (!filename) {
    toast('素材文件名或格式异常，无法下载', 'warning')
    return
  }
  const title = createElement('span', {
    title: filename,
    className: 'block max-w-[min(260px,60vw)] truncate',
  }, filename)
  const id = toastController.show({ title, message: '文件下载中…', loading: true, ttl: Infinity, closeButton: false })
  try {
    const method = await downloadUrl({ url: source.url, filename })
    // 直接链接可能打开新页面，不能将浏览器接管提示为已保存。
    toastController.update(id, {
      title,
      message: method === 'blob'
        ? '已发起保存，请查看浏览器下载列表'
        : `已尝试通过浏览器下载 ${filename}，请查看下载列表或新页面`,
      type: method === 'blob' ? 'success' : 'info',
      loading: false,
      ttl: method === 'blob' ? 3000 : 5000,
      closeButton: true,
    })
  } catch {
    toastController.update(id, { title, message: '下载失败，请重试', type: 'error', loading: false, ttl: Infinity, closeButton: true })
  }
}
