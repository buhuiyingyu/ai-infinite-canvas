// 用户消息在气泡内叠放素材，正文中的 @ 与 Skill 按原 range 交错显示。
import React from 'react'
import { Bubble, BubbleContent } from '@/components/ui/bubble'
import type { ChatMessage } from '@/stores/chatRuntimeStore'
import { ReferenceMediaStrip } from './ChatAttachments'
import { splitTextByInlineRefs } from './inlineMessageRefs'
import { findUserMessageMaterial, readUserMessageMaterials } from './chatUserMaterials'
import { ChatSkillToken } from './ChatSkillToken'
import { ChatHistoryReferenceStack } from './ChatHistoryReferenceStack'
import { ChatAssetAuditContext } from './ChatAssetAuditContext'
import { readChatAssetAuditMark } from './chatAssetAuditDisplay'

// 首次发送与历史共用素材渲染，异常素材仅在当前消息提示，保留用户正文和其余会话。
export function ChatUserMessageContent({ message, children }: { message: ChatMessage; children: React.ReactNode }) {
  const audits = React.useContext(ChatAssetAuditContext)
  let materials: ReturnType<typeof readUserMessageMaterials>
  try {
    materials = readUserMessageMaterials(message)
  } catch (error) {
    return <Bubble variant="default"><BubbleContent>{children}
      <div role="alert" className="text-destructive">{error instanceof Error ? error.message : '会话素材读取失败'}</div>
    </BubbleContent></Bubble>
  }
  const attachments = materials.map(item => ({ ...item, ...readChatAssetAuditMark(audits, message.runId, item) }))
  const skills: import('@/api/skillRef').SkillRef[] = message.skillRefs ?? message.skills ?? []
  const content = message.museRefs?.some(ref => ref.range) || message.skillRefs?.some(ref => ref.range) ? (
    <span className="whitespace-pre-wrap [overflow-wrap:anywhere]">
      {splitTextByInlineRefs(message.content, message.museRefs ?? [], message.skillRefs ?? []).map((part, index) => {
        if (!part.ref) return <React.Fragment key={index}>{part.text}</React.Fragment>
        if ('key' in part.ref) return <ChatSkillToken key={index} inline skill={part.ref} className="tc-ai-chat-bubble__skill-mention" />
        const ref = part.ref
        const item = findUserMessageMaterial(attachments, ref)
        return item ? <ReferenceMediaStrip key={index} inline items={[item]} />
          : <React.Fragment key={index}>{part.text}</React.Fragment>
      })}
    </span>
  ) : children
  return <div className="flex min-w-0 max-w-full flex-col items-end gap-2">
    {(message.content || skills.length || attachments.length) ? <Bubble variant="default" className="max-w-full">
      <BubbleContent className="tc-ai-chat-bubble__card min-w-0 rounded-[22px_4px_22px_22px] border-0 bg-[linear-gradient(135deg,#FF4D8D_0%,#FF9B6B_100%)] px-4 py-3 leading-6 text-white! [overflow-wrap:anywhere]">
        {attachments.length > 0 && <div className={message.content || skills.length ? 'mb-2 min-w-0' : 'min-w-0'}><ChatHistoryReferenceStack items={attachments} /></div>}
        {skills.filter(skill => !skill.range?.length).map((skill, index) => <ChatSkillToken key={`${skill.key}:${index}`} inline skill={skill} className="tc-ai-chat-bubble__skill-mention" />)}
        {content}
      </BubbleContent>
    </Bubble> : null}
  </div>
}
