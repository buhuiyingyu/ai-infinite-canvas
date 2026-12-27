// 处理画布选区复制的键盘入口，图数据仍由画布状态统一生成。

// 仅在没有输入焦点和文字选区时复制画布选区。
export function handleCopyShortcut(
  event: KeyboardEvent,
  mod: boolean,
  isTextInput: boolean,
  hasTextSelection: boolean,
  copySelected: () => void,
): void {
  if (mod && event.key.toLowerCase() === 'c' && !isTextInput && !hasTextSelection) {
    event.preventDefault()
    copySelected()
  }
}
