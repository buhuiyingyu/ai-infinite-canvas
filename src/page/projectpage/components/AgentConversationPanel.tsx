// 展示 Reel/Image 新建入口与会话目录，并管理搜索、分页和会话操作。
import React from 'react'
import { IconDots, IconEdit, IconPhoto, IconTrash, IconVideo } from '@tabler/icons-react'
import { Button } from '@/components/AppButton'
import { InputField as TextInput } from '@/components/form-fields'
import { DialogPanel as Modal } from '@/components/ui/dialog-panel'
import DeleteConfirmDialog from '@/page/components/DeleteConfirmDialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { getAgentConversationPage, renameAgentConversation, deleteAgentConversation, type AgentConversation, type ConversationAgent } from '@/api/agentConversations'
import { PanelCard } from '@/components/PanelCard'
import { toast } from '@/components/toast'
import ProjectDirectory from './ProjectDirectory'
import { getProjectPageSize, useProjectDirectory } from '../useProjectDirectory'
import ProjectCreateCard from './ProjectCreateCard'

type Props = { agent: ConversationAgent; userId: string; viewMode: 'grid' | 'list'; keyword: string }

// 将服务端可能封装为 parts 的标题还原为可读文本，其他标题按原文展示。
function displayTitle(title: string): string {
  if (!title.startsWith('{')) return title || '未命名会话'
  try {
    const value: unknown = JSON.parse(title)
    if (value && typeof value === 'object' && 'parts' in value && Array.isArray(value.parts)) {
      const text = value.parts
        .filter((part): part is { type: string; text: string } => part?.type === 'text' && typeof part.text === 'string')
        .map((part) => part.text).join(' ').trim()
      if (text) return text
    }
  } catch { /* 普通标题可能以花括号开头，解析失败时照原文显示。 */ }
  return title || '未命名会话'
}

// 会话卡片按 cover_url／icon 展示图片，列表缺省封面与产品标签共用类型图标；链接和菜单保持独立。
function ConversationCard({ agent, conversation, viewMode, onRename, onDelete }: {
  agent: ConversationAgent; conversation: AgentConversation; viewMode: 'grid' | 'list'; onRename: () => void; onDelete: () => void
}) {
  const title = displayTitle(conversation.title)
  const cover = conversation.cover_url || conversation.icon
  // 标签及列表缺省标识由当前产品决定，与接口返回的封面图片 icon 无关。
  const ProductIcon = agent === 'Reel' ? IconVideo : IconPhoto
  const CoverIcon = viewMode === 'list' ? ProductIcon : IconPhoto
  const href = `/generate-media/chat-${agent.toLowerCase()}?session_id=${encodeURIComponent(conversation.session_id)}`
  return <article className={viewMode === 'grid'
    ? 'tc-pm__card relative cursor-pointer overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10'
    : 'tc-pm__card relative flex min-h-16 cursor-pointer items-center gap-3 rounded-lg bg-muted/50 p-2'}>
    <div className={viewMode === 'grid'
      ? 'tc-pm__cover relative flex aspect-video w-full items-center justify-center bg-muted text-muted-foreground'
      : 'tc-pm__cover relative flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-foreground/10 text-muted-foreground'}>
      <CoverIcon size={viewMode === 'grid' ? 28 : 16} aria-hidden />
      {cover && <img src={cover} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" onError={(event) => { event.currentTarget.hidden = true }} />}
    </div>
    <div className={viewMode === 'grid' ? 'tc-pm__card-row grid min-h-16 content-center gap-1 p-3 pr-12' : 'tc-pm__card-row flex min-w-0 flex-1 flex-col pr-12 sm:flex-row sm:items-center sm:justify-between sm:gap-3'}>
      <a href={href} target="_blank" rel="noopener noreferrer" className="tc-pm__project-link min-w-0 truncate text-sm font-semibold text-foreground" aria-label={`进入${agent}会话 ${title}`} title={title}>{title}</a>
      <div className="tc-pm__details"><span className="tc-pm__badge"><ProductIcon size={12} className="mr-1 inline-block align-[-2px]" aria-hidden />{agent}</span>{conversation.updated_at && <time className="shrink-0 text-xs text-muted-foreground" dateTime={conversation.updated_at}>
        {conversation.updated_at.slice(0, 10)}
      </time>}</div>
    </div>
    <div className={`tc-pm__card-menu-area ${viewMode === 'list' ? 'is-list' : ''}`}>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label={`会话菜单：${title}`} className="bg-transparent shadow-none"><IconDots size={16} /></Button>} />
        <DropdownMenuContent align="end" className="tc-pm__menu w-max min-w-0">
          <DropdownMenuItem onClick={onRename}><IconEdit size={14} />重命名</DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onClick={onDelete}><IconTrash size={14} />删除</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  </article>
}

// 产品 Tab 挂载或关键词变化时读取会话；加载期间复用项目骨架，原新建、改名、删除及分页时序不变。
export default function AgentConversationPanel({ agent, userId, viewMode, keyword }: Props) {
  const [reloadVersion, setReloadVersion] = React.useState(0)
  const [renameTarget, setRenameTarget] = React.useState<AgentConversation | null>(null)
  const [renameDraft, setRenameDraft] = React.useState('')
  const [renameBusy, setRenameBusy] = React.useState(false)
  const [renameError, setRenameError] = React.useState('')
  const [deleteTarget, setDeleteTarget] = React.useState<AgentConversation | null>(null)
  const [deleteBusy, setDeleteBusy] = React.useState(false)
  const searchKeyword = keyword.trim()

  // 按游标确定会话请求条数，翻页保留产品和关键词，只有首屏查询接收取消信号。
  const readPage = React.useCallback((cursor?: string, signal?: AbortSignal) =>
    getAgentConversationPage(agent, getProjectPageSize(cursor), searchKeyword || undefined, cursor, signal), [agent, searchKeyword])
  const { items, loading, error, pagination } = useProjectDirectory({
    kind: 'conversation', userId, keyword: searchKeyword, readPage, reloadVersion,
    itemId: item => item.session_id,
  })

  // 打开编辑弹窗时使用卡片当前可读标题，提交时只发送新的纯文本 title。
  function openRename(item: AgentConversation) {
    setRenameTarget(item)
    setRenameDraft(displayTitle(item.title))
    setRenameError('')
  }

  // 只在成功回执后刷新当前筛选；失败保留草稿供用户重试。
  async function commitRename() {
    const title = renameDraft.trim()
    if (!renameTarget || !title || renameBusy) return
    if (title === displayTitle(renameTarget.title)) { setRenameTarget(null); return }
    setRenameBusy(true)
    setRenameError('')
    try {
      await renameAgentConversation(renameTarget.session_id, title)
      setRenameTarget(null)
      setReloadVersion((version) => version + 1)
    } catch (cause) {
      setRenameError(cause instanceof Error ? cause.message : '重命名失败，请重试')
    } finally {
      setRenameBusy(false)
    }
  }

  // 删除前保留确认步骤；成功后从服务端重读当前搜索结果以填补列表空位。
  async function confirmDelete() {
    if (!deleteTarget || deleteBusy) return
    setDeleteBusy(true)
    try {
      await deleteAgentConversation(deleteTarget.session_id)
      setDeleteTarget(null)
      setReloadVersion((version) => version + 1)
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : '删除会话失败，请重试', 'error')
    } finally {
      setDeleteBusy(false)
    }
  }

  return <section aria-label={`${agent} 会话`}>
    {error && <PanelCard padding="compact"><span role="alert" className="text-sm text-destructive">{error}</span></PanelCard>}
    {!error && <ProjectDirectory viewMode={viewMode} loading={loading} pagination={pagination}
      empty={<p className="py-12 text-center text-sm text-muted-foreground">暂无会话</p>}>
      <ProjectCreateCard viewMode={viewMode} href={`/generate-media/chat-${agent.toLowerCase()}`} label={`创建新的${agent}项目`} />
      {items.map((item) => <ConversationCard key={item.session_id} agent={agent} conversation={item} viewMode={viewMode}
        onRename={() => openRename(item)} onDelete={() => setDeleteTarget(item)} />)}
    </ProjectDirectory>}
    <Modal open={Boolean(renameTarget)} onOpenChange={(open) => { if (!open && !renameBusy) setRenameTarget(null) }} title="重命名会话">
      <div className="flex flex-col gap-3">
        <TextInput label="会话名称" value={renameDraft} disabled={renameBusy} onChange={(event) => setRenameDraft(event.currentTarget.value)}
          onKeyDown={(event) => { if (event.key === 'Enter') void commitRename() }} />
        {renameError && <span role="alert" className="text-sm text-destructive">{renameError}</span>}
        <div className="flex justify-end gap-3">
          <Button variant="ghost" disabled={renameBusy} onClick={() => setRenameTarget(null)}>取消</Button>
          <Button loading={renameBusy} disabled={!renameDraft.trim() || renameBusy} onClick={() => void commitRename()}>保存</Button>
        </div>
      </div>
    </Modal>
    <DeleteConfirmDialog open={Boolean(deleteTarget)} busy={deleteBusy} autoFocusCancel title="删除会话"
      onClose={() => setDeleteTarget(null)} onConfirm={confirmDelete}>
      确定删除「{deleteTarget ? displayTitle(deleteTarget.title) : ''}」吗？
    </DeleteConfirmDialog>
  </section>
}
