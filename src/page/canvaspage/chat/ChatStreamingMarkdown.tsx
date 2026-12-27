// 为助手 Markdown 正文中的新增文本标记渐显位置。
import { memo, useMemo } from 'react'
import type { MuseTextPart } from '@/api/museChatProtocol'
import { ChatMarkdownContent } from './ChatMarkdownContent'
import { streamMarkdownPlugin } from './streamMarkdownPlugin'
import { useStreamTextAnimation } from './useStreamTextAnimation'

// 保持同一正文容器，仅在存在实时文字范围时启用 Markdown 插件。
export const ChatStreamingMarkdown = memo(function ChatStreamingMarkdown({ part, enabled }: {
  part: MuseTextPart
  enabled: boolean
}) {
  const { ref, glyphs } = useStreamTextAnimation(part, enabled)
  const plugins = useMemo(() => glyphs && [streamMarkdownPlugin(part.text, glyphs)], [part.text, glyphs])
  return <ChatMarkdownContent contentRef={ref} markdownText={part.text} rehypePlugins={plugins} />
})
