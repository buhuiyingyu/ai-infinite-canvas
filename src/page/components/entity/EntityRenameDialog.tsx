// 为个人主体提供只修改名称的小弹窗，复用现有更新接口。
import React from 'react'
import { updateEntity } from './entityService'
import { Button } from '@/components/AppButton'
import { Field } from '@/components/form-fields'
import { toast } from '@/components/toast'
import { DialogPanel } from '@/components/ui/dialog-panel'
import { Input } from '@/components/ui/input'

type Props = {
  entityId: string
  initialName: string
  onClose: () => void
  onSaved: () => void
}

// 展示主体重命名表单与同步说明，预填当前名称；请求期间保留弹窗以避免重复提交。
export default function EntityRenameDialog({ entityId, initialName, onClose, onSaved }: Props) {
  const [name, setName] = React.useState(initialName)
  const [saving, setSaving] = React.useState(false)
  const [error, setError] = React.useState('')

  // 只更新主体名称；失败时保留输入内容供用户修改或重试。
  const save = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (saving) return
    const nextName = name.trim()
    if (!nextName) { setError('请输入名称'); return }
    if (nextName === initialName.trim()) return
    setSaving(true)
    setError('')
    try {
      await updateEntity({ entity_id: entityId, name: nextName })
      toast('主体已重命名', 'success')
      onSaved()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '重命名失败')
    } finally {
      setSaving(false)
    }
  }

  return <DialogPanel open title="重命名主体" description="修改后将同步更新主体库中的显示名称。"
    className="max-w-[min(400px,calc(100%-2rem))] gap-3.5 rounded-[14px] p-[22px] ring-0 sm:max-w-[400px]"
    headerClassName="gap-1.5 [&_[data-slot=dialog-title]]:font-semibold [&_[data-slot=dialog-title]]:leading-6 [&_[data-slot=dialog-description]]:text-xs [&_[data-slot=dialog-description]]:leading-[18px]"
    overlayClassName="bg-black/50" showCloseButton={false}
    dismissible={!saving} onOpenChange={(open) => { if (!open && !saving) onClose() }}>
    <form className="grid gap-[18px]" onSubmit={(event) => void save(event)}>
      <Field error={error}>
        <Input autoFocus aria-label="名称" className="h-10 rounded-[10px] px-2.5 focus-visible:border-primary focus-visible:ring-[3px] focus-visible:ring-primary/10"
          value={name} maxLength={50} disabled={saving} aria-invalid={Boolean(error) || undefined}
          onChange={(event) => { setName(event.currentTarget.value); setError('') }} />
      </Field>
      <div className="flex justify-end gap-2.5">
        <Button type="button" variant="outline" className="h-[34px] min-w-[68px] rounded-lg text-xs text-muted-foreground" disabled={saving} onClick={onClose}>取消</Button>
        <Button type="submit" className="h-[34px] min-w-[68px] rounded-lg text-xs font-semibold shadow-md shadow-primary/15" loading={saving} disabled={saving || !name.trim() || name.trim() === initialName.trim()}>确认</Button>
      </div>
    </form>
  </DialogPanel>
}
