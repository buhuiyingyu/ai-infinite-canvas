// 组织消息滚动区、输入区及悬浮任务宿主，尺寸测量只影响浏览器布局。
import { useContext, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { ChatMessage } from '@/stores/chatRuntimeStore'
import { useRFStore } from '@/stores/canvasStore'
import { checklistCanvasJobs, isChecklistFullySent } from './chatChecklistState'
import { ChatTaskDockContext } from './ChatTaskDockContext'
import { collectDockTasks } from './chatTaskDock'
import { useVisibleTodo } from './chatTodoVisibility'
import { MuseActionContext, museActionKey } from './MuseToolPartCard'
import './chatTaskDock.less'

type Props = { messages: ChatMessage[]; conversation: ReactNode; composer: ReactNode }

// 在输入区上方挂载步骤条和待确认清单。完成时分段退场，直接取消受理后收起并释放占位。
export function ChatTaskWorkspace({ messages, conversation, composer }: Props) {
  const { checklists, todo: latestTodo } = useMemo(() => collectDockTasks(messages), [messages])
  const actions = useContext(MuseActionContext)
  // 画布受理不更新聊天消息。直接订阅候选卡变化，最后一个 Job 到达即移除 Portal 和底部占位。
  const checklist = useRFStore(state => actions ? checklists.find(task =>
    actions.states[museActionKey(actions.sessionId, task.runId!, task.card.action_id!)] !== 'accepted'
    && !isChecklistFullySent(task.card, checklistCanvasJobs(task.card, state.nodes))) : undefined)
  const [checklistHost, setChecklistHost] = useState<HTMLDivElement | null>(null)
  const [todoHost, setTodoHost] = useState<HTMLDivElement | null>(null)
  // 只以当前计划的动作回执决定退场，不等待后续运行结束。
  const todoAccepted = Boolean(actions && latestTodo?.runId && latestTodo.card.action_id
    && actions.states[museActionKey(actions.sessionId, latestTodo.runId, latestTodo.card.action_id)] === 'accepted')
  const { todo, closing, fading, dismissing } = useVisibleTodo(actions?.sessionId, latestTodo, todoHost, todoAccepted)
  const rootRef = useRef<HTMLDivElement>(null)
  const composerRef = useRef<HTMLDivElement>(null)
  const dockRef = useRef<HTMLDivElement>(null)
  const hasTasks = Boolean(checklist || todo)
  const clearing = fading && !checklist
  const context = useMemo(() => ({
    checklist: checklist ? { key: checklist.key, target: checklistHost } : undefined,
    todo: todo ? { key: todo.key, target: todoHost, closing, dismissing } : undefined,
  }), [checklist?.key, todo?.key, checklistHost, todoHost, closing, dismissing])

  useLayoutEffect(() => {
    const root = rootRef.current!, input = composerRef.current!, dock = dockRef.current!
    // 仅剩步骤条时一次撤掉包含间距的预留高度，由 CSS 平滑收起。仍有清单时逐帧按实际高度测量。
    const measure = () => {
      const available = Math.max(0, root.clientHeight - input.offsetHeight - 72)
      root.style.setProperty('--chat-task-max-height', `${Math.min(available, root.clientHeight * 0.62)}px`)
      root.style.setProperty('--chat-task-inset', hasTasks && !clearing ? `${dock.getBoundingClientRect().height + 16}px` : '0px')
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(root); observer.observe(input); observer.observe(dock)
    return () => observer.disconnect()
  }, [hasTasks, clearing, checklist?.key])

  return <ChatTaskDockContext.Provider value={context}>
    <div ref={rootRef} data-clearing={clearing || undefined} data-todo-dismissing={dismissing || undefined} className="tc-chat-task-workspace relative flex min-h-0 flex-1 flex-col">
      {conversation}
      <div ref={composerRef} className="tc-chat-task-input relative shrink-0">
        <div ref={dockRef} aria-label="当前任务" role={hasTasks ? 'region' : undefined} data-todo-fading={fading || undefined}
          className="tc-chat-task-dock pointer-events-none absolute inset-x-4 bottom-[calc(100%+8px)] z-10 flex min-h-0 flex-col">
          <div ref={setTodoHost} className="tc-chat-task-dock__todo shrink-0" hidden={!todo} inert={closing} />
          <div ref={setChecklistHost} className="tc-chat-task-dock__checklist min-h-0" hidden={!checklist} />
        </div>
        {composer}
      </div>
    </div>
  </ChatTaskDockContext.Provider>
}
