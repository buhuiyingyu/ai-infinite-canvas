import React from 'react'

// 菜单仅发送节点身份，草稿与保存仍由节点原有编辑 Hook 管理。
export function requestNodeRename(id: string): void {
  window.dispatchEvent(new CustomEvent('canvas:rename-node', { detail: id }))
}

// 只响应当前节点的编辑请求，卸载时移除监听，避免保留旧画布的编辑入口。
function useNodeRenameRequest(id: string, begin: () => void): void {
  React.useEffect(() => {
    // 同名事件可能来自其他节点，只打开目标节点。
    const onRename = (event: Event) => {
      if ((event as CustomEvent<unknown>).detail === id) begin()
    }
    window.addEventListener('canvas:rename-node', onRename)
    return () => window.removeEventListener('canvas:rename-node', onRename)
  }, [id, begin])
}

// 名称双击时阻止事件传到画布，并打开节点或组的内联编辑。
export function handleNameDoubleClick(event: React.MouseEvent<HTMLSpanElement>, begin: () => void): void {
  event.stopPropagation()
  begin()
}

// 聚焦名称后按 Enter 打开编辑，其他按键交给原有界面处理。
export function handleNameDisplayKeyDown(event: React.KeyboardEvent<HTMLSpanElement>, begin: () => void): void {
  if (event.key === 'Enter') {
    event.preventDefault()
    event.stopPropagation()
    begin()
  }
}

// 任务节点名称输入框的 Enter 保存、Escape 取消不传给画布快捷键。
export function handleTaskNameKeyDown(
  event: React.KeyboardEvent<HTMLInputElement>,
  commit: () => void,
  cancel: () => void,
): void {
  event.stopPropagation()
  if (event.key === 'Enter') { event.preventDefault(); commit() }
  if (event.key === 'Escape') { event.preventDefault(); cancel() }
}

export type UseCommitLabelOptions = {
  labelDraft: string
  updateNodeLabel: (id: string, label: string) => void
  id: string
  setEditing: React.Dispatch<React.SetStateAction<boolean>>
}

// 写入用户确认的名称，空字符串也按草稿原意保存。
export function useCommitLabel(options: UseCommitLabelOptions) {
  const { labelDraft, updateNodeLabel, id, setEditing } = options
  return React.useCallback(() => {
    const next = labelDraft.trim()
    updateNodeLabel(id, next)
    setEditing(false)
  }, [labelDraft, id, updateNodeLabel])
}

// 管理任务节点名称草稿、焦点及开始和取消事件，提交继续复用现有回写规则。
export function useTaskNameEditor({ label, updateNodeLabel, id, viewOnly }: {
  label: string
  updateNodeLabel: UseCommitLabelOptions['updateNodeLabel']
  id: string
  viewOnly: boolean
}) {
  const [editing, setEditing] = React.useState(false)
  const [labelDraft, setLabelDraft] = React.useState(label)
  const labelInputRef = React.useRef<HTMLInputElement | null>(null)

  React.useEffect(() => {
    setLabelDraft(label)
  }, [label])
  React.useEffect(() => {
    if (editing && labelInputRef.current) {
      labelInputRef.current.focus()
      labelInputRef.current.select()
    }
  }, [editing])

  const commitLabel = useCommitLabel({ labelDraft, updateNodeLabel, id, setEditing })
  // 输入变化只更新草稿，提交时再写入画布状态。
  const onLabelDraftChange = React.useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    setLabelDraft(event.currentTarget.value)
  }, [])
  // 取消时恢复当前名称，避免未提交草稿留在下一次编辑中。
  const cancelEdit = React.useCallback(() => {
    setLabelDraft(label)
    setEditing(false)
  }, [label])
  // 只读状态不允许打开任务节点名称编辑。
  const startEdit = React.useCallback(() => {
    if (!viewOnly) setEditing(true)
  }, [viewOnly])

  useNodeRenameRequest(id, startEdit)
  return { editing, labelDraft, labelInputRef, onLabelDraftChange, commitLabel, cancelEdit, startEdit }
}

// 管理组名编辑及只读切换；取消或提交后忽略可能紧随发生的失焦提交。
export function useGroupNameEditor({ label, id, renameGroup, viewOnly }: {
  label: string
  id: string
  renameGroup: (id: string, label: string) => void
  viewOnly: boolean
}) {
  const [editing, setEditing] = React.useState(false)
  const [draftLabel, setDraftLabel] = React.useState(label)
  const closedRef = React.useRef(false)

  React.useEffect(() => {
    if (!editing) setDraftLabel(label)
  }, [editing, label])

  // 只读时不能打开编辑；允许编辑时同步当前组名并清除上次关闭的失焦标记。
  const begin = React.useCallback(() => {
    if (viewOnly) return
    closedRef.current = false
    setDraftLabel(label)
    setEditing(true)
  }, [label, viewOnly])

  // Escape 取消编辑，阻止输入框卸载时的失焦再次保存旧草稿。
  const cancel = React.useCallback(() => {
    closedRef.current = true
    setDraftLabel(label)
    setEditing(false)
  }, [label])

  // 编辑期间切入只读时取消草稿，防止输入框失焦把旧值写入画布。
  React.useEffect(() => {
    if (viewOnly && editing) cancel()
  }, [cancel, editing, viewOnly])

  // Enter 或失焦提交有效的新组名；空白及未变化的草稿不写入画布。
  const submit = React.useCallback(() => {
    if (closedRef.current) return
    if (viewOnly) { cancel(); return }
    closedRef.current = true
    const next = draftLabel.trim()
    if (next && next !== label) renameGroup(id, next)
    setEditing(false)
  }, [cancel, draftLabel, id, label, renameGroup, viewOnly])

  // 输入变化只更新草稿，提交时再调用画布重命名操作。
  const onDraftChange = React.useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    setDraftLabel(event.currentTarget.value)
  }, [])

  // 编辑期间按 Enter 提交，按 Escape 取消；两者都不交给画布快捷键。
  const onKeyDown = React.useCallback((event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      event.stopPropagation()
      submit()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      cancel()
    }
  }, [cancel, submit])

  useNodeRenameRequest(id, begin)
  return { editing, draftLabel, begin, submit, onDraftChange, onKeyDown }
}
