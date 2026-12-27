// 项目面板与账号弹窗共享同一份 Dreamina 账号选择、绑定和表单草稿。
import React from 'react'
import { type DreaminaAccountDto, type DreaminaProjectBindingDto } from '@/api/types'
import { deleteDreaminaAccount, deleteDreaminaProjectBinding, getDreaminaProjectBinding, importDreaminaLoginResponse, listDreaminaAccounts, probeDreaminaAccount, upsertDreaminaAccount, upsertDreaminaProjectBinding } from '@/api/dreamina'
import { notifications } from '@/components/ui/notifications'

// 健康检查与登录导入均展示服务端返回的探测结果。
function notifyProbe(probe: Awaited<ReturnType<typeof probeDreaminaAccount>>) {
  notifications.show({ title: probe.ok ? '成功' : '失败', message: probe.message, autoClose: 2500, color: probe.ok ? 'green' : 'red' })
}

// 仅在项目面板打开时加载账号及绑定，关闭面板仍保留尚未提交的输入。
export function useDreaminaAccounts(mounted: boolean, currentProjectId: string) {
  const [dreaminaAccounts, setDreaminaAccounts] = React.useState<DreaminaAccountDto[]>([])
  const [dreaminaBinding, setDreaminaBinding] = React.useState<DreaminaProjectBindingDto | null>(null)
  const [dreaminaLoading, setDreaminaLoading] = React.useState(false)
  const [dreaminaBindingSaving, setDreaminaBindingSaving] = React.useState(false)
  const [dreaminaAccountModalOpen, setDreaminaAccountModalOpen] = React.useState(false)
  const [dreaminaSelectedAccountId, setDreaminaSelectedAccountId] = React.useState<string | null>(null)
  const [dreaminaNewAccountLabel, setDreaminaNewAccountLabel] = React.useState('')
  const [dreaminaNewAccountCliPath, setDreaminaNewAccountCliPath] = React.useState('')
  const [dreaminaLoginJson, setDreaminaLoginJson] = React.useState('')
  // 项目绑定和账号管理使用同一份选项，保留接口顺序与未就绪标记。
  const dreaminaAccountOptions = React.useMemo(() => dreaminaAccounts.map(account => ({
    value: account.id,
    label: `${account.label}${account.lastError ? ' · 未就绪' : ''}`,
  })), [dreaminaAccounts])
  const selectedDreaminaAccount = React.useMemo(
    () => dreaminaAccounts.find((account) => account.id === dreaminaSelectedAccountId) || null,
    [dreaminaAccounts, dreaminaSelectedAccountId],
  )
  const boundDreaminaAccount = React.useMemo(
    () => dreaminaAccounts.find((account) => account.id === dreaminaBinding?.accountId) || null,
    [dreaminaAccounts, dreaminaBinding?.accountId],
  )

  // 先加载账号再回读项目绑定，以绑定状态恢复两处选择器的当前值。
  const reloadDreaminaState = React.useCallback(async () => {
    if (!mounted) return
    setDreaminaLoading(true)
    try {
      const accounts = await listDreaminaAccounts()
      setDreaminaAccounts(accounts)
      if (currentProjectId) {
        const binding = await getDreaminaProjectBinding(currentProjectId)
        setDreaminaBinding(binding)
        setDreaminaSelectedAccountId(binding?.accountId || null)
      } else {
        setDreaminaBinding(null)
        setDreaminaSelectedAccountId(null)
      }
    } catch (error) {
      console.error('加载 Dreamina 状态失败:', error)
      setDreaminaAccounts([])
      setDreaminaBinding(null)
    } finally {
      setDreaminaLoading(false)
    }
  }, [mounted, currentProjectId])
  React.useEffect(() => {
    void reloadDreaminaState()
  }, [reloadDreaminaState])

  // 按当前选中账号保存项目绑定，保留请求期间的按钮加载状态。
  const handleSaveDreaminaBinding = React.useCallback(async () => {
    if (!currentProjectId) return
    if (!dreaminaSelectedAccountId) {
      notifications.show({ title: '失败', message: '请先选择一个 Dreamina 账号', autoClose: 2000, color: 'red' })
      return
    }
    setDreaminaBindingSaving(true)
    try {
      const binding = await upsertDreaminaProjectBinding(currentProjectId, {
        accountId: dreaminaSelectedAccountId,
        enabled: true,
      })
      setDreaminaBinding(binding)
      notifications.show({ title: '成功', message: 'Dreamina 项目账号已绑定', autoClose: 2000, color: 'green' })
    } catch (error) {
      console.error('保存 Dreamina 绑定失败:', error)
      notifications.show({ title: '失败', message: '保存 Dreamina 绑定失败', autoClose: 2500, color: 'red' })
    } finally {
      setDreaminaBindingSaving(false)
    }
  }, [currentProjectId, dreaminaSelectedAccountId])

  // 新建成功后清空表单，重新读取账号与项目绑定。
  const handleCreateDreaminaAccount = React.useCallback(async () => {
    const nextLabel = dreaminaNewAccountLabel.trim()
    if (!nextLabel) {
      notifications.show({ title: '失败', message: '请先填写账号名称', autoClose: 2000, color: 'red' })
      return
    }
    try {
      const account = await upsertDreaminaAccount({
        label: nextLabel,
        cliPath: dreaminaNewAccountCliPath.trim() || null,
      })
      setDreaminaNewAccountLabel('')
      setDreaminaNewAccountCliPath('')
      setDreaminaSelectedAccountId(account.id)
      await reloadDreaminaState()
      notifications.show({ title: '成功', message: 'Dreamina 账号已创建', autoClose: 2000, color: 'green' })
    } catch (error) {
      console.error('创建 Dreamina 账号失败:', error)
      notifications.show({ title: '失败', message: '创建 Dreamina 账号失败', autoClose: 2500, color: 'red' })
    }
  }, [dreaminaNewAccountCliPath, dreaminaNewAccountLabel, reloadDreaminaState])

  // 登录响应只传给选中的账号，导入完成后清空输入并刷新探测结果。
  const handleImportDreaminaLogin = React.useCallback(async () => {
    if (!dreaminaSelectedAccountId) {
      notifications.show({ title: '失败', message: '请先选择账号', autoClose: 2000, color: 'red' })
      return
    }
    const nextJson = dreaminaLoginJson.trim()
    if (!nextJson) {
      notifications.show({ title: '失败', message: '请先粘贴登录 JSON', autoClose: 2000, color: 'red' })
      return
    }
    try {
      const probe = await importDreaminaLoginResponse(dreaminaSelectedAccountId, nextJson)
      setDreaminaLoginJson('')
      await reloadDreaminaState()
      notifyProbe(probe)
    } catch (error) {
      console.error('导入 Dreamina 登录态失败:', error)
      notifications.show({ title: '失败', message: '导入 Dreamina 登录态失败', autoClose: 2500, color: 'red' })
    }
  }, [dreaminaLoginJson, dreaminaSelectedAccountId, reloadDreaminaState])

  // 检查当前账号，再读取列表中的就绪标记。
  const handleProbeDreaminaAccount = React.useCallback(async () => {
    if (!dreaminaSelectedAccountId) return
    try {
      const probe = await probeDreaminaAccount(dreaminaSelectedAccountId)
      await reloadDreaminaState()
      notifyProbe(probe)
    } catch (error) {
      console.error('检查 Dreamina 账号失败:', error)
      notifications.show({ title: '失败', message: '检查 Dreamina 账号失败', autoClose: 2500, color: 'red' })
    }
  }, [dreaminaSelectedAccountId, reloadDreaminaState])

  // 解绑成功后按原顺序清除本地绑定并重新读取服务端状态。
  const removeBinding = async () => {
    if (!currentProjectId) return
    try {
      await deleteDreaminaProjectBinding(currentProjectId)
      setDreaminaBinding(null)
      await reloadDreaminaState()
      notifications.show({ title: '成功', message: 'Dreamina 项目绑定已移除', autoClose: 2000, color: 'green' })
    } catch (error) {
      console.error('删除 Dreamina 项目绑定失败:', error)
      notifications.show({ title: '失败', message: '删除 Dreamina 项目绑定失败', autoClose: 2500, color: 'red' })
    }
  }

  // 删除账号前保留浏览器确认步骤，取消时不发送请求。
  const removeAccount = async () => {
    if (!dreaminaSelectedAccountId) return
    if (!window.confirm('确定删除当前 Dreamina 账号吗？')) return
    try {
      await deleteDreaminaAccount(dreaminaSelectedAccountId)
      setDreaminaSelectedAccountId(null)
      await reloadDreaminaState()
      notifications.show({ title: '成功', message: 'Dreamina 账号已删除', autoClose: 2000, color: 'green' })
    } catch (error) {
      console.error('删除 Dreamina 账号失败:', error)
      notifications.show({ title: '失败', message: '删除 Dreamina 账号失败', autoClose: 2500, color: 'red' })
    }
  }

  // 从面板标题和绑定区打开同一个管理弹窗。
  const openAccounts = () => setDreaminaAccountModalOpen(true)
  const selection = {
    options: dreaminaAccountOptions,
    value: dreaminaSelectedAccountId,
    onValueChange: setDreaminaSelectedAccountId,
  }
  return {
    openAccounts,
    binding: {
      selection, loading: dreaminaLoading, saving: dreaminaBindingSaving,
      hasBinding: Boolean(dreaminaBinding), account: boundDreaminaAccount,
      onManage: openAccounts, onProbe: handleProbeDreaminaAccount,
      onSave: handleSaveDreaminaBinding, onRemove: removeBinding,
    },
    dialog: {
      selection, open: dreaminaAccountModalOpen, onClose: () => setDreaminaAccountModalOpen(false),
      account: selectedDreaminaAccount, onProbe: handleProbeDreaminaAccount,
      label: dreaminaNewAccountLabel, onLabelChange: setDreaminaNewAccountLabel,
      cliPath: dreaminaNewAccountCliPath, onCliPathChange: setDreaminaNewAccountCliPath,
      loginJson: dreaminaLoginJson, onLoginChange: setDreaminaLoginJson,
      onCreate: handleCreateDreaminaAccount, onImport: handleImportDreaminaLogin, onRemove: removeAccount,
    },
  }
}
