// 管理动态资源失败的单次刷新、跨刷新标记和独立于路由的错误通知。
const RETRY_KEY = 'design.resource-load-retry.v1'

type RecoveryEnvironment = {
  storage: () => Storage
  reload: () => void
}

// 仅识别浏览器模块请求及 Vite 样式预加载失败，排除业务请求和模块执行异常。
export function isResourceLoadError(error: unknown): boolean {
  if (!(error instanceof Error)) return false
  return /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS for/i.test(error.message)
}

// 建立单页生命周期的恢复器；存储不可用时转为手动刷新，避免无法记住次数而循环。
export function createResourceLoadRecovery(environment: RecoveryEnvironment) {
  let ready = false
  let interacted = false
  let failed = false
  let showDialog = false
  const listeners = new Set<() => void>()

  // 通知独立弹窗宿主，多个失败只产生一次状态变化。
  function notifyFailure() {
    showDialog = true
    listeners.forEach(listener => listener())
  }

  // 写入后回读，只有确实能跨刷新保留标记才允许自动刷新。
  function rememberAttempt(): boolean {
    try {
      const storage = environment.storage()
      storage.setItem(RETRY_KEY, '1')
      return storage.getItem(RETRY_KEY) === '1'
    } catch {
      return false
    }
  }

  // 首次启动未交互时最多刷新一次，其余情况保持原页等待用户确认。
  function handleError(error: unknown) {
    if (!isResourceLoadError(error) || failed) return
    failed = true
    let attempted = true
    try {
      attempted = environment.storage().getItem(RETRY_KEY) !== null
    } catch {
      // 隐私模式或浏览器禁用存储时无法可靠限制次数。
    }
    const remembered = rememberAttempt()
    if (!ready && !interacted && !attempted && remembered) {
      environment.reload()
      return
    }
    notifyFailure()
  }

  // 业务路由成功挂载后结束首次加载阶段；失败后的迟到挂载不能清除重试标记。
  function markReady() {
    if (failed) return
    ready = true
    try {
      environment.storage().removeItem(RETRY_KEY)
    } catch {
      // 清理失败只会保守地保留手动刷新，不阻止正常页面使用。
    }
  }

  // 首次真实交互后不再自动刷新，覆盖路由尚在加载时输入或上传的情况。
  function markInteracted() {
    interacted = true
  }

  // 手动刷新也保留恢复标记，且原址刷新保留项目、画布、会话及锚点。
  function reload() {
    rememberAttempt()
    environment.reload()
  }

  // 供 React 订阅弹窗状态，并在宿主卸载时清理订阅。
  function subscribe(listener: () => void) {
    listeners.add(listener)
    return () => { listeners.delete(listener) }
  }

  // 提供稳定的布尔快照，避免 React 订阅产生重复渲染。
  function getSnapshot() {
    return showDialog
  }

  return { handleError, markReady, markInteracted, reload, subscribe, getSnapshot }
}

export const resourceLoadRecovery = createResourceLoadRecovery({
  storage: () => window.sessionStorage,
  reload: () => window.location.reload(),
})

// 在路由挂载前监听 Vite 分包错误与真实交互；保留 import 拒绝，避免 lazy 收到 undefined。
export function installResourceLoadRecovery() {
  // Vite 预加载事件携带实际的 import 拒绝原因。
  const handlePreloadError = (event: Event) => {
    resourceLoadRecovery.handleError((event as Event & { payload: unknown }).payload)
  }
  // 忽略脚本派发的事件，仅真实用户操作使启动阶段转为保守处理。
  const handleInteraction = (event: Event) => {
    if (event.isTrusted) resourceLoadRecovery.markInteracted()
  }
  window.addEventListener('vite:preloadError', handlePreloadError)
  const events = ['pointerdown', 'keydown', 'input', 'drop'] as const
  events.forEach(name => window.addEventListener(name, handleInteraction, true))
  return () => {
    window.removeEventListener('vite:preloadError', handlePreloadError)
    events.forEach(name => window.removeEventListener(name, handleInteraction, true))
  }
}
