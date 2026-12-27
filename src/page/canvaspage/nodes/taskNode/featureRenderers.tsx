import React from 'react'
import type { TaskNodeFeature } from '@/page/canvaspage/nodes/taskNodeSchema'
import { ImageContent } from './components/ImageContent'
import { AudioContent } from './components/AudioContent'

export type FeatureRendererContext = {
  videoContent: React.ReactNode | null
  imageProps: React.ComponentProps<typeof ImageContent>
  audioProps: React.ComponentProps<typeof AudioContent>
}

type Renderer = (ctx: FeatureRendererContext) => React.ReactNode

const featureRenderers: Partial<Record<TaskNodeFeature, Renderer>> = {
  image: (ctx) => <ImageContent {...ctx.imageProps} />,
  video: (ctx) => ctx.videoContent,
  audio: (ctx) => <AudioContent {...ctx.audioProps} />,
}

// 按当前节点定义中的媒体能力渲染对应内容区。
export const renderFeatureBlocks = (features: TaskNodeFeature[], ctx: FeatureRendererContext) => {
  const rendered: React.ReactNode[] = []
  features.forEach(feature => {
    const renderer = featureRenderers[feature]
    if (!renderer) return
    const node = renderer(ctx)
    if (node) {
      const key = `feature-${feature}`
      if (React.isValidElement(node)) {
        rendered.push(React.cloneElement(node, { key }))
      } else {
        rendered.push(<React.Fragment key={key}>{node}</React.Fragment>)
      }
    }
  })
  return rendered
}
