// 统一展示聊天等待行、公开活动摘要和工具状态，不展示原始推理或内部工具载荷。
import { IconCircleCheck, IconAlertCircle, IconLoader2, IconBrain, IconFileDescription, IconScript, IconStack2, type TablerIcon } from '@tabler/icons-react'
import type { MuseActivityPart, MuseToolPart } from '@/api/museChatProtocol'
import { Collapsible, CollapsibleContent } from '@/components/ui/collapsible'
import { ChatDisclosureTrigger } from './ChatDisclosureTrigger'
import { ChatActivityDetails } from './ChatActivityDetails'
import type { ChatDisclosure } from './useChatDisclosures'

// 按片段类型和状态生成公开标题、图标、运行标记及详情，仅在获取节点成功时显示叠层图标。
function describeActivity(part: MuseActivityPart | MuseToolPart) {
  const running = part.status === 'running' || part.status === 'in_progress'
  const failed = part.status === 'failed'
  const label = part.display_name || '工具'
  const status = running ? `正在${label}…` : part.status === 'cancelled' ? `${label}已取消` : `${label}${failed ? '失败' : '完成'}`
  const Icon = failed ? IconAlertCircle
    : part.type === 'thinking' ? IconBrain
    : running ? IconLoader2
    : part.type === 'skill_load' ? IconScript
    : part.type === 'file_read' ? IconFileDescription
    : part.type === 'get_nodes' && part.status === 'succeeded' ? IconStack2
    : IconCircleCheck
  const text = 'text' in part && part.text ? part.text : 'summary' in part && typeof part.summary === 'string' ? part.summary : undefined
  // 只展示技能和文件的公开名称，普通工具的 name 是调用标识。
  const name = (part.type === 'skill_load' || part.type === 'file_read') && part.name
    ? `${part.name}${part.source === 'recommended' ? ' · 推荐' : ''}` : undefined
  return { Icon, status, text, name, running }
}

// 标题和数量沿用扫光，只有已展开的本轮公开思考文字参与连续渐显。
export function ChatActivity(props: { part: MuseActivityPart | MuseToolPart; disclosure?: ChatDisclosure; countLabel?: string; animateText?: boolean } | { waitingLabel: string; waitingIcon: TablerIcon }) {
  const disclosure = 'part' in props ? props.disclosure : undefined
  const waitingLabel = 'waitingLabel' in props ? props.waitingLabel : undefined
  const { Icon, status, text, name, running } = 'part' in props ? describeActivity(props.part)
    : { Icon: props.waitingIcon, status: `${props.waitingLabel}…`, text: undefined, name: undefined, running: true }
  const header = <>
    <Icon aria-hidden size={15} className={Icon === IconLoader2 ? 'animate-spin' : ''} />
    <span className={running ? 'tc-chat-activity-running' : undefined}>{status}{'part' in props && props.countLabel}</span>
  </>
  const className = 'my-1 text-xs leading-6 text-muted-foreground'
  // 技能和文件即使只有名称、没有增量说明也可以展开。
  if (!text && !name) return <div className={className} role={waitingLabel ? 'status' : undefined} aria-label={waitingLabel}>
    <div className="flex flex-wrap items-center gap-1.5">{header}</div>
  </div>

  // keepMounted 会保留收起的内容，隐藏期间直接显示增量，避免重开时补播。
  const thinking = 'part' in props && props.part.type === 'thinking' ? props.part : undefined
  return <Collapsible className={className} open={disclosure?.open} onOpenChange={disclosure?.onOpenChange}>
    <ChatDisclosureTrigger>{header}</ChatDisclosureTrigger>
    {/* 竖线对齐 15px 图标的中心，连同左边距和内边距保持原有 20px 文字缩进。 */}
    <CollapsibleContent keepMounted className="tc-chat-disclosure-panel ml-[7px] border-l border-border/70 pl-3">
      <ChatActivityDetails name={name} text={text} thinking={thinking}
        enabled={Boolean('part' in props && props.animateText && disclosure?.open)} />
    </CollapsibleContent>
  </Collapsible>
}
