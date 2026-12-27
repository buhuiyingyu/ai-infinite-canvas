// 管理节点操作区正文展开与收起，面板随正文自然增高，不修改节点或重建编辑器。
import React from 'react'
import { IconArrowsDiagonal, IconArrowsDiagonalMinimize2 } from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import { NodeBottomPanel } from '../../NodeShell'
import './expandableNodePanel.less'

// 只给正文设置展开高度，引用和底部操作仍按各自的内容排版。
export function ExpandableNodePanel({ children, nodeId, ...props }: React.ComponentProps<typeof NodeBottomPanel> & { nodeId: string }) {
  const panelRef = React.useRef<HTMLDivElement>(null)
  const [targetHeight, setTargetHeight] = React.useState<number | null>(null)
  const editorId = React.useId()
  const expanded = targetHeight !== null

  // 面板复用于另一节点时恢复默认；显示状态由上层挂载控制，不跨节点保留展开状态。
  React.useEffect(() => { setTargetHeight(null) }, [nodeId])

  // 按点击时的正文实高增加 160px，收起时恢复编辑器原有的自适应高度。
  function toggleExpanded(event: React.MouseEvent<HTMLButtonElement>) {
    event.stopPropagation()
    const editor = panelRef.current?.querySelector<HTMLElement>('.node-prompt-reference-editor')
    if (editor) setTargetHeight(expanded ? null : editor.offsetHeight + 160)
  }

  return <NodeBottomPanel {...props} ref={panelRef} data-prompt-expanded={expanded || undefined}
    style={expanded ? { ...props.style, '--node-prompt-expanded-height': `${targetHeight}px` } as React.CSSProperties : props.style}>
    <Button type="button" variant="ghost" size="icon" aria-label={expanded ? '收起输入框' : '展开输入框'}
      aria-expanded={expanded} aria-controls={editorId}
      className="nodrag nopan absolute right-3.5 top-3.5 z-10 size-7 rounded-md bg-transparent text-slate-400 hover:bg-slate-100 hover:text-slate-500"
      onPointerDown={event => event.stopPropagation()}
      onMouseDown={event => event.preventDefault()} onClick={toggleExpanded}>
      {expanded ? <IconArrowsDiagonalMinimize2 className="size-4" aria-hidden /> : <IconArrowsDiagonal className="size-4" aria-hidden />}
    </Button>
    <div id={editorId}>{children}</div>
  </NodeBottomPanel>
}
