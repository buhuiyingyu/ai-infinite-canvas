import { memo, type Ref } from 'react'
import { MarkdownContent, type MarkdownContentProps } from '@/components/MarkdownContent'

// 复用聊天正文容器，流式助手可通过引用定位当前片段的临时标记。
export const ChatMarkdownContent = memo(function ChatMarkdownContent({ markdownText, contentRef, rehypePlugins }: {
  markdownText: string
  contentRef?: Ref<HTMLDivElement>
  rehypePlugins?: MarkdownContentProps['rehypePlugins']
}) {
  if (!String(markdownText || '').trim()) return null
  return (
    <div ref={contentRef} className="tc-ai-chat-bubble__content leading-normal max-w-full overflow-hidden">
      <MarkdownContent markdownText={markdownText} variant="chat" rehypePlugins={rehypePlugins} />
    </div>
  )
})
