// 导出当前已应用条件的 CSV；独立管理下载状态、取消与失败提示。
import { useEffect, useRef, useState } from 'react'
import { IconDownload } from '@tabler/icons-react'
import { exportUsageConsumptions, type UsageQuery } from '@/api/usage'
import { Button } from '@/components/ui/button'
import { downloadUrl } from '@/lib/download'

// 条件变化或页面卸载时取消下载，避免迟到的文件与当前筛选条件不一致。
export default function UsageDownloadButton({ query, disabled, total }: { query: UsageQuery; disabled: boolean; total: number | null }) {
  const controllerRef = useRef<AbortController | null>(null)
  const [downloading, setDownloading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    setDownloading(false)
    setError(null)
    return () => { controllerRef.current?.abort(); controllerRef.current = null }
  }, [query])

  // 使用公共鉴权请求读取后端文件；只触发浏览器下载，不宣称文件已保存到磁盘。
  async function download() {
    if (controllerRef.current || disabled) return
    const controller = new AbortController()
    controllerRef.current = controller
    setDownloading(true)
    setError(null)
    try {
      const blob = await exportUsageConsumptions(query, Intl.DateTimeFormat().resolvedOptions().timeZone, controller.signal)
      if (controller.signal.aborted) return
      const url = URL.createObjectURL(blob)
      try {
        await downloadUrl({ url, filename: 'design-usage-details.csv', preferBlob: false, fallbackTarget: '_self' })
      } finally {
        URL.revokeObjectURL(url)
      }
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : '下载失败，请重试')
    } finally {
      if (controllerRef.current === controller) {
        controllerRef.current = null
        setDownloading(false)
      }
    }
  }

  return <div className="flex flex-col items-end gap-1 sm:ml-auto">
    <Button variant="outline" disabled={disabled || downloading} onClick={download}>
      <IconDownload aria-hidden />{downloading ? '正在下载…' : '下载明细'}
    </Button>
    {total !== null && total > 5000 && <p className="text-xs text-muted-foreground">单次最多导出 5000 条，可缩小筛选范围</p>}
    {error && <p role="alert" className="max-w-72 text-xs text-destructive">下载失败：{error}，请重试</p>}
  </div>
}
