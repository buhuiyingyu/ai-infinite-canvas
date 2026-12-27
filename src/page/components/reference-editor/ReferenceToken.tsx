// 首页、AI 对话和节点提示词共用的原子素材标签，展示信息从当前输入框的素材池读取。
import React from 'react'
import { Node, mergeAttributes } from '@tiptap/core'
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react'
import { preserveTokenSelection, removeInlineToken } from './inlineToken'
import { IconX } from '@tabler/icons-react'
import { Button } from '@/components/AppButton'
import { CanvasNodeKindIcon } from '@/page/canvaspage/nodes/CanvasNodeTypeIcon'
import { ChatReferenceAuditIcon } from '@/page/canvaspage/chat/ChatReferenceChip'
import { MaterialContext } from '@/page/canvaspage/chat/mention/chatEditorContext'

// 三处输入框共用静态引用胶囊，不弹内容或名称；关闭只删除当前原子节点，保留素材池及审核。
function ReferenceToken(props: NodeViewProps) {
  const { node } = props
  const { materials, disabled } = React.useContext(MaterialContext)
  const item = materials.find(item => item.sourceKey === node.attrs.sourceKey)
  const name = String(node.attrs.name)
  const displayName = item?.name ?? String(node.attrs.displayName || name)
  const entity = node.attrs.kind === 'entity'
  return <NodeViewWrapper as="span" contentEditable={false} className="chat-reference-token" data-reference-kind={node.attrs.kind} data-reference-name={displayName}
    onMouseDown={preserveTokenSelection}>
      <span className="chat-reference-token__content">
        <span className="chat-reference-token__thumbnail" aria-hidden="true">
          {item?.imageUrl ? <img src={item.imageUrl} alt="" draggable={false} /> : <CanvasNodeKindIcon kind={node.attrs.kind} size={16} />}
        </span>
        <span className="chat-reference-token__name">{entity ? `@${displayName}` : displayName}</span>
      </span>
    <ChatReferenceAuditIcon status={item?.auditStatus} error={item?.auditError} className="size-4" />
    {!disabled && <Button type="button" variant="ghost" size="icon-xs" className="chat-reference-token__remove"
      aria-label={`移除引用 ${displayName}`} onClick={event => { event.stopPropagation(); removeInlineToken(props, disabled) }}>
      <IconX aria-hidden className="size-2.5" />
    </Button>}
  </NodeViewWrapper>
}

export const ReferenceNode = Node.create({
  name: 'chatReference', group: 'inline', inline: true, atom: true,
  // 只保存来源、正文身份和显示名；缩略图及审核状态从当前素材池读取，不进入正文或接口。
  addAttributes() { return { id: { default: '' }, sourceKey: { default: null }, name: { default: '' }, displayName: { default: '' }, kind: { default: 'image' } } },
  // 外来 HTML 不可创建引用；粘贴统一走纯文本入口。
  parseHTML() { return [] },
  // HTML 导出只保留可读名称。
  renderHTML({ node, HTMLAttributes }) { return ['span', mergeAttributes(HTMLAttributes), `@${node.attrs.name}`] },
  // 复制为普通文本，避免跨会话复制失效的素材身份。
  renderText({ node }) { return `@${node.attrs.name}` },
  // 用 React 渲染同款素材标签。
  addNodeView() { return ReactNodeViewRenderer(ReferenceToken) },
})
