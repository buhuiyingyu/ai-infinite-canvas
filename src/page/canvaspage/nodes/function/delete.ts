// 统一处理画布选区删除快捷键，避免容器与全局监听重复写入撤销记录。

// 输入框和只读画布不删除选区；实际图清理由画布状态执行。
export function handleDeleteShortcut(
  event: KeyboardEvent,
  isTextInput: boolean,
  viewOnly: boolean,
  removeSelected: () => void,
): void {
  if ((event.key === 'Delete' || event.key === 'Backspace') && !isTextInput && !viewOnly) {
    event.preventDefault()
    removeSelected()
  }
}
