// 展示尚未取得服务端完整卡片的 Job 加载状态，成功后由正式节点替换。
import { NodeShell } from './NodeShell'
import { GenerationErrorContent } from './taskNode/components/GenerationErrorContent'
import { GenerationOverlay } from './taskNode/components/GenerationOverlay'
import type { NodeProps } from '@xyflow/react'

// 由外层 Job 占位提供类型对应的展示尺寸，加载和查询错误均铺满同一外框，不提供占位重试。
export function JobNode({ data, selected }: NodeProps) {
  const kind = data.kind === 'video' || data.kind === 'image' || data.kind === 'audio' ? data.kind : 'text'
  return <NodeShell selected={selected} className="h-full w-full">
    {data.generationError
      ? <GenerationErrorContent kind={kind} error={data.generationError} />
      : <GenerationOverlay visible status={data.status === 'queued' ? 'queued' : 'running'} />}
  </NodeShell>
}
