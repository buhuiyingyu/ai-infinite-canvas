import React from 'react'
import { Button } from '@/components/AppButton'
import { Input } from '@/components/ui/input'
import { toast } from '@/components/toast'

type Props = {
  projectName: string
  canEdit: boolean
  onRename: (nextName: string) => Promise<void>
}

// 在画布导航中展示并内联重命名当前项目，保存成功后由父组件同步项目运行态。
export default function ProjectIdentityCell({ projectName, canEdit, onRename }: Props) {
  const [editing, setEditing] = React.useState(false)
  const [draft, setDraft] = React.useState('')
  const [saving, setSaving] = React.useState(false)
  const inputRef = React.useRef<HTMLInputElement>(null)
  const committingRef = React.useRef(false)
  const cancelBlurRef = React.useRef(false)

  // 从当前名称开始编辑，并选中原文字以便直接替换。
  const beginEdit = () => {
    if (!canEdit) return
    setDraft(projectName)
    cancelBlurRef.current = false
    committingRef.current = false
    setEditing(true)
  }

  React.useEffect(() => {
    // 输入框挂载后主动聚焦并全选，点击名称后即可直接键入替换。
    if (editing) {
      inputRef.current?.focus()
      inputRef.current?.select()
    }
  }, [editing])

  // Enter 或失焦时只提交一次；请求失败则保留草稿供用户重试。
  const commit = async () => {
    if (committingRef.current) return
    const nextName = draft.trim()
    if (!nextName) {
      toast('项目名称不能为空', 'error')
      inputRef.current?.focus()
      return
    }
    if (nextName === projectName) {
      setEditing(false)
      return
    }
    committingRef.current = true
    setSaving(true)
    try {
      await onRename(nextName)
      setEditing(false)
    } catch (error) {
      committingRef.current = false
      toast(error instanceof Error ? error.message : '重命名失败，请稍后重试', 'error')
      inputRef.current?.focus()
    } finally {
      setSaving(false)
    }
  }

  return (
    editing ? (
      <Input ref={inputRef} aria-label="项目名称" className="h-8 w-[180px] shrink-0 rounded-lg bg-white px-2 font-medium focus:border-primary focus:ring-2 focus:ring-primary/20 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 max-sm:w-24" value={draft}
        disabled={saving} onChange={(event) => setDraft(event.currentTarget.value)}
        onBlur={() => { if (!cancelBlurRef.current) void commit() }}
        onKeyDown={(event) => {
          // 中文输入法的确认键只用于选词，不触发改名提交或取消。
          if (event.nativeEvent.isComposing || event.keyCode === 229) return
          if (event.key === 'Enter') { event.preventDefault(); void commit() }
          if (event.key === 'Escape' && !saving) {
            cancelBlurRef.current = true
            setEditing(false)
          }
        }} />
    ) : (
      <Button variant="ghost" className="min-w-0 max-w-48 hover:bg-gray-200 max-sm:max-w-24" title={canEdit ? '点击修改项目名称' : projectName}
        aria-label={canEdit ? `重命名项目：${projectName}` : projectName} disabled={!canEdit} onClick={beginEdit}>
        <span className="truncate">{projectName}</span>
      </Button>
    )
  )
}
