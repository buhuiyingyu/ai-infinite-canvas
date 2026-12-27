// 项目面板的 Dreamina 绑定区和账号管理弹窗，共用账号选择与检查操作。
import { DialogPanel as Modal } from '@/components/ui/dialog-panel'
import { SelectField as Select, InputField as TextInput, TextareaField as Textarea } from '@/components/form-fields'
import { InlinePanel } from '@/components/InlinePanel'
import { Button } from '@/components/AppButton'
import type { useDreaminaAccounts } from '../useDreaminaAccounts'

type Settings = ReturnType<typeof useDreaminaAccounts>

// 已绑定账号与当前选择可以不同，只有保存后才更新绑定说明。
export function DreaminaProjectBinding({ selection, loading, saving, hasBinding, account, onManage, onProbe, onSave, onRemove }: Settings['binding']) {
  return <InlinePanel>
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-3 justify-between items-center">
        <div>
          <span className="font-semibold text-sm">Dreamina / 即梦</span>
          <span className="text-xs text-muted-foreground">{account
            ? `当前项目已绑定账号 ${account.label}`
            : '当前项目尚未绑定 Dreamina 账号'}</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button size="default" variant="secondary" onClick={onManage}>管理账号</Button>
          <Button size="default" variant="ghost" onClick={() => void onProbe()} disabled={!selection.value}>检查</Button>
        </div>
      </div>
      <div className="flex items-end gap-2 flex-nowrap">
        <Select label="项目账号" placeholder={loading ? '加载中...' : '选择 Dreamina 账号'} {...selection} className="flex-1" />
        <Button size="sm" loading={saving} onClick={() => void onSave()}>保存绑定</Button>
        <Button size="sm" variant="destructive" disabled={!hasBinding} onClick={onRemove}>解绑</Button>
      </div>
    </div>
  </InlinePanel>
}

// 在同一个受控弹窗中创建账号、导入登录响应、检查或删除选中账号。
export function DreaminaAccountDialog({
  selection, open, onClose, account, onProbe, label, onLabelChange, cliPath, onCliPathChange,
  loginJson, onLoginChange, onCreate, onImport, onRemove,
}: Settings['dialog']) {
  return <Modal open={open} onOpenChange={next => { if (!next) onClose() }} title="Dreamina 账号管理" className="sm:max-w-3xl">
    <div className="flex flex-col gap-3">
      <TextInput label="新账号名称" placeholder="例如：项目 A 专用即梦" value={label} onChange={e => onLabelChange(e.currentTarget.value)} />
      <TextInput label="CLI 路径（可选）" placeholder="dreamina" value={cliPath} onChange={e => onCliPathChange(e.currentTarget.value)} />
      <div className="flex flex-wrap items-center gap-3 justify-end">
        <Button onClick={() => void onCreate()}>创建账号</Button>
      </div>
      <Select label="当前操作账号" {...selection} />
      <Textarea label="导入登录 JSON" placeholder="把 dreamina import_login_response 需要的完整 JSON 粘贴到这里" value={loginJson} onChange={e => onLoginChange(e.currentTarget.value)} rows={6} />
      <div className="flex flex-wrap gap-3 justify-between items-center">
        <span className="text-xs text-muted-foreground">{account
          ? `当前账号：${account.label}。支持账号创建、登录态导入、健康检查和删除。`
          : '支持账号创建、登录态导入、健康检查和删除。'}</span>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" onClick={() => void onImport()} disabled={!selection.value}>导入登录态</Button>
          <Button variant="ghost" onClick={() => void onProbe()} disabled={!selection.value}>检查账号</Button>
          <Button variant="destructive" disabled={!selection.value} onClick={onRemove}>删除账号</Button>
        </div>
      </div>
    </div>
  </Modal>
}
