// 供画布快捷键、剪贴板和触控板事件共用的文本输入区域判断。

// 同时匹配控件本身与富文本内部元素，保留原来仅识别显式可编辑区域的规则。
export function isTextInputElement(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && Boolean(target.closest('input, textarea, [contenteditable="true"]'))
}
