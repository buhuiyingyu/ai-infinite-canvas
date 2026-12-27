import { memo } from 'react'
import ReactMarkdown, { type Components, type Options } from 'react-markdown'
import remarkGfm from 'remark-gfm'

export type MarkdownContentProps = {
  markdownText: string
  variant: 'chat' | 'canvas'
  rehypePlugins?: Options['rehypePlugins']
}

// 渲染器身份固定，正文增量与临时渐显标记更新时避免重挂整段结构。
const markdownComponents: Components = {
  p: ({ node: _node, ...props }) => <p className="tc-ai-chat-markdown__paragraph" {...props} />,
  a: ({ node: _node, ...props }) => <a className="tc-ai-chat-markdown__link text-inherit" target="_blank" rel="noreferrer" {...props} />,
  ul: ({ node: _node, ...props }) => <ul className="tc-ai-chat-markdown__list" {...props} />,
  ol: ({ node: _node, ...props }) => <ol className="tc-ai-chat-markdown__list" {...props} />,
  li: ({ node: _node, ...props }) => <li className="tc-ai-chat-markdown__list-item" {...props} />,
  blockquote: ({ node: _node, ...props }) => <blockquote className="tc-ai-chat-markdown__blockquote opacity-92" {...props} />,
  img: ({ node: _node, ...props }) => <img className="block w-[min(100%,_320px)] max-w-full h-auto max-h-80 object-cover rounded-lg border border-border bg-muted" loading="lazy" referrerPolicy="no-referrer" {...props} />,
  h1: ({ node: _node, ...props }) => <h1 className="tc-ai-chat-markdown__heading leading-normal font-bold text-xs" {...props} />,
  h2: ({ node: _node, ...props }) => <h2 className="tc-ai-chat-markdown__heading leading-normal font-bold text-xs" {...props} />,
  h3: ({ node: _node, ...props }) => <h3 className="tc-ai-chat-markdown__heading tc-ai-chat-markdown__heading--h3 leading-normal font-bold" {...props} />,
  h4: ({ node: _node, ...props }) => <h4 className="tc-ai-chat-markdown__heading tc-ai-chat-markdown__heading--h4 leading-normal font-bold" {...props} />,
  h5: ({ node: _node, ...props }) => <h5 className="tc-ai-chat-markdown__heading leading-normal font-bold" {...props} />,
  h6: ({ node: _node, ...props }) => <h6 className="tc-ai-chat-markdown__heading leading-normal font-bold" {...props} />,
  code: ({ node: _node, className, children, ...props }) => {
    const isInline = !String(className || '').includes('language-')
    if (isInline) {
      return <code className="tc-ai-chat-markdown__code tc-ai-chat-markdown__code--inline font-mono text-xs rounded-lg bg-muted" {...props}>{children}</code>
    }
    return <code className={`tc-ai-chat-markdown__code tc-ai-chat-markdown__code--block  font-mono text-xs${className || ''}`.trim()} {...props}>{children}</code>
  },
  pre: ({ node: _node, ...props }) => <pre className="tc-ai-chat-markdown__pre overflow-hidden rounded-lg bg-muted whitespace-pre-wrap" {...props} />,
  hr: ({ node: _node, ...props }) => <hr className="tc-ai-chat-markdown__divider border-0" {...props} />,
  table: ({ node: _node, ...props }) => (
    <div className="tc-ai-chat-markdown__table-scroll w-full max-w-full overflow-x-auto">
      <table className="tc-ai-chat-markdown__table w-max min-w-full" {...props} />
    </div>
  ),
  thead: ({ node: _node, ...props }) => <thead  {...props} />,
  tbody: ({ node: _node, ...props }) => <tbody  {...props} />,
  tr: ({ node: _node, ...props }) => <tr className="tc-ai-chat-markdown__table-row" {...props} />,
  th: ({ node: _node, ...props }) => <th className="tc-ai-chat-markdown__table-cell tc-ai-chat-markdown__table-cell--head text-left font-bold bg-muted" {...props} />,
  td: ({ node: _node, ...props }) => <td className="tc-ai-chat-markdown__table-cell text-left" {...props} />,
}

// 共用 Markdown 样式，按调用方需要在解析后处理正文节点。
export const MarkdownContent = memo(function MarkdownContent({
  markdownText,
  variant,
  rehypePlugins,
}: MarkdownContentProps) {
  if (!String(markdownText || '').trim()) return null

  return (
    <div className={`tc-ai-chat-markdown tc-markdown tc-markdown--${variant}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={rehypePlugins}
        components={markdownComponents}
      >
        {markdownText}
      </ReactMarkdown>
    </div>
  )
})
