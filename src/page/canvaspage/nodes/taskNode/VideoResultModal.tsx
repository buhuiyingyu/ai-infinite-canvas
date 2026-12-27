import { Card as UiCard } from '@/components/ui/card'
import { DialogPanel as Modal } from '@/components/ui/dialog-panel'
import { Button } from '@/components/AppButton'

import { IconVideo } from '@tabler/icons-react'

import type { CanvasResult } from '../../canvasContent'

type VideoResultModalProps = {
  opened: boolean
  onClose: () => void
  videos: CanvasResult[]
  selectedResultId?: string | null
  onSelectPrimary: (resultId: string) => void
  onPreview: (video: CanvasResult) => void
  galleryCardBackground: string
  mediaFallbackSurface: string
  mediaFallbackText: string
  title?: string
}

// 历史卡片展示结果缩略图和毫秒时长换算的整秒标签，全屏预览仅在后端给出 http_url 时开放。
export function VideoResultModal({
  opened,
  onClose,
  videos,
  selectedResultId,
  onSelectPrimary,
  onPreview,
  galleryCardBackground,
  mediaFallbackSurface,
  mediaFallbackText,
  title = '选择主视频',
}: VideoResultModalProps) {
  return (
    <Modal open={opened} onOpenChange={(open) => { if (!open) (onClose)(); }} title={videos.length > 0 ? title : '视频历史记录'} className="sm:max-w-5xl"><div className="flex flex-col gap-3">{videos.length === 0 ? (
          (() => (
              <div className="text-center" style={{padding: '40px 20px', color: mediaFallbackText}}><IconVideo size={48} className="mb-4 opacity-50" /><span className="text-sm text-muted-foreground">暂无视频生成历史
                </span><span className="text-xs text-muted-foreground mt-1">生成视频后，这里将显示所有历史记录，你可以选择效果最好的作为主视频
                </span></div>
          ))()
        ) : (
          <>
            <span className="text-xs text-muted-foreground">当前共有 {videos.length}个视频。点击「设为主视频」可更新本节点主视频，点击「全屏预览」可放大查看。
            </span>
            <div className="overflow-y-auto" style={{maxHeight: '60vh'}}><div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {videos.map((video, idx) => {
                  const isPrimary = video.id === selectedResultId
                  return (
                    <UiCard key={video.id} className="rounded-lg p-2" style={{background: galleryCardBackground}}><div className="rounded-lg overflow-hidden border-0 mb-1.5 relative" style={{background: mediaFallbackSurface}}>{video.thumbnail_url ? <img src={video.thumbnail_url} alt={video.name || '视频缩略图'} className="w-full h-45 object-cover block" /> : <div className="flex h-45 items-center justify-center"><IconVideo size={32} /></div>}{typeof video.duration_milliseconds === 'number' && video.duration_milliseconds > 0 && (
                          <div className="absolute bottom-1 right-1 bg-muted text-primary-foreground text-xs rounded-lg" style={{padding: '2px 6px'}}>{Math.round(video.duration_milliseconds / 1000)}s
                          </div>
                        )}</div><div className="flex flex-wrap items-center gap-3 justify-between"><span className="text-xs text-muted-foreground">{isPrimary
                            ? `主视频 · 第 ${idx + 1} 个`
                            : `第 ${idx + 1} 个`}</span><div className="flex flex-wrap items-center gap-1"><Button size="xs" variant="ghost" disabled={!video.http_url} onClick={() => onPreview(video)}>全屏预览
                          </Button>{!isPrimary && (
                            <Button size="xs" variant="ghost" onClick={() => {
                                onSelectPrimary(video.id)
                                onClose()
                              }}>设为主视频
                            </Button>
                          )}</div></div></UiCard>
                  )
                })}
              </div></div>
          </>
        )}</div></Modal>
  )
}
