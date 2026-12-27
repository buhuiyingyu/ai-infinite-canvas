// 展示用户引用、助手消息和轮末合并的生成提示，片段仍使用原消息身份。
import { IconAlertCircle, IconBan, IconCircleCheck, IconLoader2 } from '@tabler/icons-react'
import { cn } from 'cn'
import type { MuseMediaPart } from '@/api/museChatProtocol'
import { Bubble, BubbleContent } from '@/components/ui/bubble'
import { Message, MessageContent } from '@/components/ui/message'
import type { ChatMessage } from '@/stores/chatRuntimeStore'
import { ChatMarkdownContent } from './ChatMarkdownContent'
import { ChatStreamingMarkdown } from './ChatStreamingMarkdown'
import { ChatUserMessageContent } from './ChatUserMessageContent'
import { MuseToolPartCard } from './MuseToolPartCard'
import { ChatActivity } from './ChatActivity'
import type { useChatDisclosures } from './useChatDisclosures'
import { isMuseCard } from './museMessageParts'
import { groupChatGenerationHints, type ChatBubbleParts } from './chatGenerationHints'
import { useContext, type ReactNode } from 'react'
import { ChatTaskDockContext, taskDockTarget, type ChatTaskDockState } from './ChatTaskDockContext'

const processing = { Icon: IconLoader2, label: '生成任务处理中' }
const mediaStatuses = {
  submitted: processing,
  in_progress: processing,
  succeeded: { Icon: IconCircleCheck, label: '生成完成' },
  failed: { Icon: IconAlertCircle, label: '生成失败' },
  cancelled: { Icon: IconBan, label: '已取消' },
}

// 非清单媒体在状态或失败原文后显示同组数量，仅处理中展示加载图标和文字扫光。
function ChatMediaStatus({ part, countLabel }: { part: MuseMediaPart; countLabel?: string }) {
  const { Icon, label } = mediaStatuses[part.status]
  const pending = part.status === 'submitted' || part.status === 'in_progress'
  return <div className="my-2 flex items-start gap-1.5 text-xs text-muted-foreground">
    <Icon size={15} aria-hidden="true" className={pending ? 'shrink-0 animate-spin motion-reduce:animate-none' : 'shrink-0'} />
    <span className={cn('min-w-0 [overflow-wrap:anywhere]', pending && 'tc-chat-activity-running')}>{part.status === 'failed' ? part.error_message ?? label : label}{countLabel}</span>
  </div>
}

export type ChatBubbleLayout = ChatBubbleParts & { hidden: boolean; joinPrevious: boolean; joinNext: boolean }

// 按归拢后的片段判断可见性，移空的原行不留间距，仅有生成提示的末行仍可见。
export function getChatBubbleLayout(message: ChatMessage, dock: ChatTaskDockState | null, parts = groupChatGenerationHints([message])[0]): ChatBubbleLayout {
  const hidden = message.role !== 'user' && !message.notice && !message.error && !parts.generationHints.length
    && parts.body.every(part => {
      if (part.type === 'media.asset_audit') return true
      // 任务区接管后，步骤条无论悬浮还是隐藏，都不占用消息行。
      if (dock && part.type === 'card.todo_list') return true
      if (isMuseCard(part)) return Boolean(taskDockTarget(dock, message.id, part))
      return part.type === 'media' && Boolean(part.checklist_id) || part.type === 'output_text' && !part.text.trim()
    })
  return { ...parts, hidden, joinPrevious: false, joinNext: false }
}

// 连续回复只清除相接两侧的内边距和首尾片段外边距，等待行和独立回复保留默认留白。
export function ChatAssistantContent({ children, layout }: { children: ReactNode; layout?: ChatBubbleLayout }) {
  return <Bubble variant="ghost" className="w-full max-w-full">
    {/* 询问收起后只剩标题，下一行沿用自身间距，避免被完整卡片的下方留白撑开。 */}
    <BubbleContent className={cn(
      'tc-ai-chat-bubble__card w-full rounded-none border-0 [&>section:not([data-closed])+div]:mt-4',
      layout?.joinPrevious ? 'pt-0! [&>:first-child]:mt-0!' : 'pt-3!',
      layout?.joinNext ? 'pb-0! [&>:last-child]:mb-0!' : 'pb-3!',
    )}>
      {children}
    </BubbleContent>
  </Bubble>
}

// 正文与公开思考共用本轮渐显条件，保留卡片和轮末生成提示顺序。
export function ChatBubble({ message, layout, disclosureFor, hasLaterUserMessage, cancelled = false, loadingPaused = false, animateText = false }: {
  animateText?: boolean
  hasLaterUserMessage?: boolean
  message: ChatMessage; layout?: ChatBubbleLayout; disclosureFor?: ReturnType<typeof useChatDisclosures>; cancelled?: boolean; loadingPaused?: boolean
}) {
  const user = message.role === 'user'
  const dock = useContext(ChatTaskDockContext)
  const row = layout ?? getChatBubbleLayout(message, dock)
  const canAnimate = animateText && !cancelled && !loadingPaused
    && message.messageStatus !== 'cancelled' && message.messageStatus !== 'failed' && !message.error
  return <Message align={user ? 'end' : 'start'} className={cn(
    'tc-ai-chat-bubble', user ? 'tc-ai-chat-bubble--user' : 'tc-ai-chat-bubble--assistant',
    row.hidden && 'hidden',
    // 列表统一 gap-5（20px），只在两条可见助手消息交界处收回 8px。
    row.joinPrevious && '-mt-2',
    loadingPaused && 'tc-ai-chat-bubble--paused [&_.animate-spin]:[animation-play-state:paused]',
  )} data-chat-message-id={message.id}>
    <MessageContent className={user ? 'w-fit max-w-[85%]' : 'w-full max-w-full'}>
      {user ? <ChatUserMessageContent message={message}><ChatMarkdownContent markdownText={message.content} /></ChatUserMessageContent>
        : <ChatAssistantContent layout={row}>
          {row.body.map(part => {
            if (part.type === 'media.asset_audit') return null
            if (part.type === 'output_text') return part.text.trim() ? <div key={part.part_index} className="my-3 text-sm leading-7 [overflow-wrap:anywhere]">
              <ChatStreamingMarkdown part={part} enabled={canAnimate} />
              {part.status === 'failed' ? <p className="text-xs text-destructive">本段输出中断</p> : null}
            </div> : null
            // 旧计划、取消的计划和宿主尚未挂载的计划都不能回到正文，也不保留展开的浮层。
            if (dock && part.type === 'card.todo_list' && !taskDockTarget(dock, message.id, part)) return null
            if (isMuseCard(part)) return <MuseToolPartCard key={part.type === 'card.generation_checklist' ? part.checklist_id + ':' + part.version : part.part_index}
              disclosure={part.type === 'card.generation_checklist' ? undefined : disclosureFor?.(message.runId, part)}
              part={part} messageId={message.id} runId={message.runId ?? ''} hasLaterUserMessage={hasLaterUserMessage}
              stopped={cancelled} loadingPaused={loadingPaused} />
            if (part.type === 'media') return part.checklist_id ? null : <ChatMediaStatus key={part.part_index} part={part} />
            return <ChatActivity key={part.part_index} part={part} animateText={canAnimate} disclosure={disclosureFor?.(message.runId, part)} />
          })}
          {message.notice ? <p role="status" className="whitespace-pre-wrap text-sm text-muted-foreground">{message.notice}</p> : null}
          {message.error ? <p role="alert" className="whitespace-pre-wrap text-sm text-destructive">{message.error}</p> : null}
          {row.generationHints.map(({ part, count }) => {
            // 以组内首个片段为键，数量变化时保留同一行的状态和动效。
            const key = `${part.message_id}:${part.part_index}`
            const countLabel = count > 1 ? `（${count}）` : undefined
            return part.type === 'media' ? <ChatMediaStatus key={key} part={part} countLabel={countLabel} />
              : <ChatActivity key={key} part={part} countLabel={countLabel} disclosure={disclosureFor?.(message.runId, part)} />
          })}
        </ChatAssistantContent>}
    </MessageContent>
  </Message>
}
