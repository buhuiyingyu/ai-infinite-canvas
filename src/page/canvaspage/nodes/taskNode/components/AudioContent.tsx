import { EmptyNodeContent } from './EmptyNodeContent'
import type React from 'react'
import { AudioPlayer } from './AudioPlayer'

type AudioContentProps = {
  url?: string | null
  title?: string | null
  durationSeconds?: number | null
  onRequestSelect: (event: React.PointerEvent<HTMLElement>) => void
}

// 保留节点外壳与空态，将结果秒时长传给播放器；仅有地址时挂载，切换地址重置播放运行态。
export function AudioContent({ url, title, durationSeconds, onRequestSelect }: AudioContentProps) {
  return (
    <div className="tc-task-node__audio flex flex-1 flex-col w-full min-w-0 min-h-0 box-border p-4.5 rounded-[inherit] bg-transparent text-foreground">
      {url ? <AudioPlayer key={url} url={url} title={title} durationSeconds={durationSeconds} onRequestSelect={onRequestSelect} />
        : <div className="flex-1"><EmptyNodeContent kind="audio" /></div>}
    </div>
  )
}
