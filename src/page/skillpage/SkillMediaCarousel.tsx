// Skill 详情专用图片／视频轮播，管理手动切换、媒体加载和离场停止播放。
import React from 'react'
import { IconBolt, IconChevronLeft, IconChevronRight, IconLoader2, IconPlayerPlayFilled } from '@tabler/icons-react'
import type { SkillMedia } from '@/api/skills'
import { Button } from '@/components/AppButton'
import { toast } from '@/components/toast'

type Props = { covers: SkillMedia[]; name: string; credits: number | null | undefined }

// 翻页或重试重新挂载媒体，错误交给公共 toast；视频卸载时暂停，返回该页从头等待用户播放。
function SkillPreviewMedia({ cover, label }: { cover: SkillMedia; label: string }) {
  const videoRef = React.useRef<HTMLVideoElement>(null)
  const [loading, setLoading] = React.useState(true)
  const [failed, setFailed] = React.useState(false)
  const [started, setStarted] = React.useState(false)
  const [attempt, setAttempt] = React.useState(0)

  React.useEffect(() => {
    const video = videoRef.current
    return () => { video?.pause() }
  }, [attempt])

  // 播放被拒绝时 toast 提示并保留播放按钮；离场中止和已有资源错误不再重复提示。
  const play = async () => {
    const video = videoRef.current
    if (!video) return
    try {
      await video.play()
    } catch {
      if (video.isConnected && !video.error) toast('播放失败，请重试', 'error')
    }
  }

  // 更换媒体元素以重新请求当前地址，不改写接口返回的资源 URL。
  const retry = () => {
    setFailed(false)
    setLoading(true)
    setStarted(false)
    setAttempt(value => value + 1)
  }

  // 资源失败仅保留重试入口，错误消息不占用弹窗布局。
  const handleMediaError = () => {
    setFailed(true)
    toast('预览加载失败，请重试', 'error')
  }

  if (cover.http_url === null) return <p className="text-sm text-muted-foreground">暂无效果预览</p>
  if (failed) return <Button variant="ghost" onClick={retry}>重新加载预览</Button>

  return <>
    {cover.type === 'video'
      ? <video ref={videoRef} key={attempt} className="absolute inset-0 size-full object-contain" src={cover.http_url} poster={cover.thumbnail_http_url ?? undefined}
        aria-label={label} controls={started} playsInline preload="metadata" onLoadedMetadata={() => setLoading(false)} onPlay={() => setStarted(true)} onError={handleMediaError} />
      : <img key={attempt} className="absolute inset-0 size-full object-contain" src={cover.http_url} alt={label} onLoad={() => setLoading(false)} onError={handleMediaError} />}
    {loading && <span role="status" className="pointer-events-none relative flex items-center gap-2 rounded-lg bg-background/85 px-3 py-2 text-sm text-muted-foreground"><IconLoader2 aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />预览加载中</span>}
    {cover.type === 'video' && !loading && !started && <div className="relative grid justify-items-center gap-2">
      <Button variant="ghost" size="icon" className="size-14 rounded-full bg-black/45 text-white hover:bg-black/60 hover:text-white" aria-label="播放效果视频" onClick={() => void play()}><IconPlayerPlayFilled aria-hidden className="size-6" /></Button>
    </div>}
  </>
}

// 预览按容器宽度保持 16:9 画幅；仅容器自身聚焦时接管方向键。
export function SkillMediaCarousel({ covers, name, credits }: Props) {
  const [index, setIndex] = React.useState(0)
  const cover = covers[index]
  // 翻页只改变本地索引，不请求详情、不自动轮播；空列表没有可切换的页。
  const move = (offset: number) => {
    if (covers.length > 1) setIndex(value => (value + offset + covers.length) % covers.length)
  }

  return <div className="skill-detail-media relative aspect-video w-full overflow-hidden rounded-2xl bg-[#f5f4fa] outline-offset-4 focus-visible:outline-2 focus-visible:outline-ring"
    role="region" aria-roledescription="轮播" aria-label={`${name} 效果预览`} tabIndex={covers.length > 1 ? 0 : undefined}
    onKeyDown={event => {
      // 视频控件与子按钮保留自己的键盘行为，避免快进操作误触翻页。
      if (event.target !== event.currentTarget || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return
      event.preventDefault()
      move(event.key === 'ArrowLeft' ? -1 : 1)
    }}>
    <div key={`${index}:${cover?.id}`} className="absolute inset-0 grid place-items-center animate-in fade-in duration-150 motion-reduce:animate-none">
      {cover ? <SkillPreviewMedia cover={cover} label={`${name} 效果预览 ${index + 1}`} /> : <p className="text-sm text-muted-foreground">暂无效果预览</p>}
    </div>
    {credits !== undefined && <span className="skill-detail-credits pointer-events-none absolute top-3 left-3 inline-flex max-w-[calc(100%-120px)] items-center gap-1 rounded-lg bg-black/45 px-2 py-1.5 text-xs leading-4 text-white max-[400px]:top-2 max-[400px]:left-2">
      <IconBolt aria-hidden className="size-3.5 shrink-0" />{credits === null ? '积分未设置' : `该作品消耗 ${credits} 积分`}
    </span>}
    {covers.length > 1 && <div className="skill-detail-pagination absolute top-3 right-3 flex items-center rounded-full bg-black/45 text-sm font-semibold text-white max-[400px]:top-2 max-[400px]:right-2">
      <Button variant="ghost" size="icon-sm" className="rounded-full text-white hover:bg-white/15 hover:text-white" aria-label="上一张效果预览" onClick={() => move(-1)}><IconChevronLeft aria-hidden className="size-4" /></Button>
      <span className="min-w-8 text-center tabular-nums" role="status" aria-live="polite" aria-atomic="true" aria-label={`第 ${index + 1} 项，共 ${covers.length} 项`}>{index + 1}/{covers.length}</span>
      <Button variant="ghost" size="icon-sm" className="rounded-full text-white hover:bg-white/15 hover:text-white" aria-label="下一张效果预览" onClick={() => move(1)}><IconChevronRight aria-hidden className="size-4" /></Button>
    </div>}
  </div>
}
