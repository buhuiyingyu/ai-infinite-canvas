// 统一画布任务节点与组节点名称的展示和双击编辑输入框样式。
import React from 'react'
import { Input } from '@/components/ui/input'
import { cn } from 'cn'
import { handleNameDisplayKeyDown, handleNameDoubleClick } from './function/rename'
import { NodeNameIcon } from './NodeNameIcon'
import type { TaskNodeKind } from './taskNodeSchema'

type EditableNodeNameProps = {
  kind: TaskNodeKind | 'group'
  label: string
  name: string
  editing: boolean
  draft: string
  viewOnly: boolean
  onStartEdit: () => void
  onDraftChange: React.ChangeEventHandler<HTMLInputElement>
  onCommit: () => void
  onKeyDown: React.KeyboardEventHandler<HTMLInputElement>
  inputRef?: React.Ref<HTMLInputElement>
  className?: string
}

// 展示配置类型图标（组保留固定图标），保留调用方保存规则，并让名称文本与输入框共用高度和文字起点。
export function EditableNodeName({ kind, label, name, editing, draft, viewOnly, onStartEdit, onDraftChange, onCommit, onKeyDown, inputRef, className }: EditableNodeNameProps) {
  return <div className={cn('flex h-6 min-w-0 items-center pl-1 text-xs text-muted-foreground', className)}>
    <NodeNameIcon kind={kind} />
    {editing ? (
      <Input ref={inputRef} autoFocus aria-label={name} disabled={viewOnly} className="nodrag nopan h-6 min-w-24 flex-1 rounded-[4px] px-1 py-0 text-xs leading-4" value={draft}
        onChange={onDraftChange} onBlur={onCommit} onClick={event => event.stopPropagation()} onKeyDown={onKeyDown} />
    ) : (
      <span className="min-w-0 truncate pl-1 leading-4 cursor-pointer focus-visible:outline focus-visible:outline-ring" title={label} tabIndex={viewOnly ? -1 : 0} role="button" aria-label={`重命名：${label}`}
        onDoubleClick={event => handleNameDoubleClick(event, onStartEdit)}
        onKeyDown={event => handleNameDisplayKeyDown(event, onStartEdit)}>{label}</span>
    )}
  </div>
}
