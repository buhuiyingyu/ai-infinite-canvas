// 提供媒体预览下载按钮，使用本次预览的素材名称、格式和原链接。
import { useState } from 'react'
import { IconDownload, IconLoader2 } from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import { downloadMedia } from '@/page/components/assets/downloadMedia'
import type { MediaPreview } from './previewMedia'

// 按钮只维护本地加载状态，文件命名和通知由公共下载流程处理。
export function PreviewDownloadButton({ preview }: { preview: MediaPreview }) {
  const [downloading, setDownloading] = useState(false)

  // 下载当前预览的素材，失败或浏览器接管后恢复按钮。
  const download = async () => {
    setDownloading(true)
    try {
      await downloadMedia({ url: preview.url, name: preview.name, fileFormat: preview.details?.file_format })
    } finally {
      setDownloading(false)
    }
  }

  return <Button className="bg-violet-500 text-white hover:bg-violet-600" disabled={downloading} onClick={() => void download()}>
    {downloading ? <IconLoader2 className="animate-spin motion-reduce:animate-none" aria-hidden /> : <IconDownload aria-hidden />}
    {downloading ? '下载中…' : '下载'}
  </Button>
}
