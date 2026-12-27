// 展示当前视频结果的封面、悬停播放层与用户主动抽取的预览帧。
import type { CanvasResult } from '../../../canvasContent'
import { Button } from '@/components/AppButton'

import { setAideaonImageDragData } from '@/page/canvaspage/dnd/setAideaonImageDragData'
import { EmptyNodeContent } from './EmptyNodeContent'
import { handleNodeWheelCapture } from '../../nodeWheel'
import { isRemoteUrl } from '../utils'
import { useMediaPreviewFrame } from '../useMediaPreviewFrame'
import { useVideoPreview } from '../useVideoPreview'
import { GenerationOverlay } from './GenerationOverlay'
import { VideoPlaybackControls } from './VideoPlaybackControls'


type FrameSample = {
  url: string
  time: number
}

type VideoContentProps = {
  results: CanvasResult[]
  selectedResultId?: string | null
  placeholderHeight: number
  fixedFrame?: boolean
  videoSurface: string
  mediaOverlayText: string
  mediaFallbackSurface: string
  inlineDividerColor: string
  frameSamples: FrameSample[]
  cleanupFrameSamples: () => void
}

// 封面和就绪原片各自按自然比例排版，抽帧列表独立保留拖出热区。
export function VideoContent({
  results,
  selectedResultId,
  placeholderHeight,
  fixedFrame = false,
  videoSurface,
  mediaOverlayText,
  mediaFallbackSurface,
  inlineDividerColor,
  frameSamples,
  cleanupFrameSamples,
}: VideoContentProps) {
  const index = results.findIndex(item => item.id === selectedResultId)
  const current = results[index]
  const { frameRef, imageRef, previewKey, frameHeight, locked, pending, failed } = useMediaPreviewFrame({
    src: current?.thumbnail_url, resultId: selectedResultId, fixedFrame, placeholderHeight,
  })
  // 缺少封面时由空态占位，允许原片就绪后接替占位自然撑高。
  const reserveFrame = fixedFrame || pending || failed
  const videoUrl = isRemoteUrl(current?.http_url) ? current?.http_url : null
  const preview = useVideoPreview(selectedResultId, videoUrl)
  return (
    <div ref={frameRef} className="video-content relative w-full min-h-0 rounded-[12px] flex flex-col gap-1.5" style={{height: reserveFrame ? frameHeight : undefined, overflow: reserveFrame ? 'hidden' : undefined, background: 'inherit', color: mediaOverlayText}}>
      {/* 与外壳生成提示共用正文中心，不随多结果标题或抽帧列表挤占封面而偏移。 */}
      <GenerationOverlay visible={pending && !fixedFrame} label="加载中" />
      {results.length > 1 && <div className="video-content-header shrink-0 flex items-center justify-between gap-1 flex-nowrap"><span className="video-content-header-text text-xs text-muted-foreground line-clamp-1 flex-1 min-w-0">{results.length > 0
            ? `共 ${results.length} 个${index >= 0 ? `（第 ${index + 1}）` : ''}`
            : '生成中...'}</span></div>}{frameSamples.length > 0 && (
        <div className="video-content-actions-row shrink-0 flex items-center gap-1.5 justify-end flex-nowrap"><Button size="default" variant="ghost" onClick={cleanupFrameSamples} className="video-content-clear-frames">清空帧
          </Button></div>
      )}<div className={`video-content-media relative w-full rounded-[12px] bg-inherit ${reserveFrame ? 'min-h-0 flex-1' : 'shrink-0'}`}
        onMouseEnter={preview.enter} onMouseLeave={preview.leave}>
        {current?.thumbnail_url ? (
        <img key={previewKey} ref={imageRef} src={current.thumbnail_url} alt={current.name || '视频缩略图'} draggable={false} className={`video-content-player rounded-[12px] w-full max-w-full block shrink-0 ${locked ? 'absolute inset-0 h-full object-contain' : 'h-auto'}`} style={{backgroundColor: videoSurface, opacity: pending || failed ? 0 : 1}} />
      ) : (
        <div className="video-content-placeholder shrink-0 rounded-[12px]" style={{height: fixedFrame ? '100%' : placeholderHeight}}><EmptyNodeContent kind="video" />
        </div>
      )}
        {failed && <div aria-hidden="true" className="absolute inset-0 rounded-[12px] bg-inherit flex items-center justify-center text-xs pointer-events-none">
          资源不可用
        </div>}
        {preview.phase && videoUrl && <VideoPlaybackControls key={JSON.stringify([selectedResultId, videoUrl])}
          phase={preview.phase} src={videoUrl} poster={current?.thumbnail_url || undefined}
          fixedFrame={reserveFrame} onLeave={preview.leave} onEvict={preview.evict} />}
      </div>{frameSamples.length > 0 && (
        <div onWheelCapture={locked ? handleNodeWheelCapture : undefined} className={`video-content-frames grid gap-1.5 ${locked ? 'max-h-1/3 shrink-0 overflow-y-auto' : ''}`} style={{gridTemplateColumns: 'repeat(auto-fill, minmax(72px, 1fr))'}}>{frameSamples.map((frame) => (
            <div key={`${frame.url}-${frame.time}`} title="拖拽到画布生成图片节点" draggable
              onMouseDown={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}
              onDragStart={(evt) => {
                // 图片和卡片都可作为拖拽起点，冒泡到此处统一写入帧信息和通用图片数据。
                evt.dataTransfer.setData(
                  'application/aideaon-frame-sample',
                  JSON.stringify({ url: frame.url, remoteUrl: null, time: frame.time }),
                )
                setAideaonImageDragData(evt, frame.url)
              }} className="video-content-frame-card nodrag nopan flex flex-col gap-1" style={{cursor: 'grab'}}>
              <div className="video-content-frame-thumb nodrag nopan rounded-lg overflow-hidden w-full" style={{background: mediaFallbackSurface, border: `1px solid ${inlineDividerColor}`}}>
                <img src={frame.url} alt={`${frame.time.toFixed(2)} 秒画面帧`} draggable className="video-content-frame-img nodrag nopan w-full h-auto block" />
              </div>
              <span className="video-content-frame-time text-xs text-muted-foreground">{frame.time.toFixed(2)}s</span>
            </div>
          ))}</div>
      )}</div>
  )
}
