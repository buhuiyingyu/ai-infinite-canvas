// 维护提示词输入与 @引用的文本转换，光标定位和键盘事件仍由输入组件负责。
export type PromptMentionRange = { at: number; caret: number; filter: string }

// 按当前光标判断是否正在输入 @引用，并返回要替换的文本范围。
export function findPromptMention(value: string, caret: number): PromptMentionRange | null {
  const before = value.slice(0, caret)
  const at = before.lastIndexOf('@')
  const lastSpace = Math.max(before.lastIndexOf(' '), before.lastIndexOf('\n'))
  return at >= 0 && at >= lastSpace ? { at, caret, filter: before.slice(at + 1) } : null
}

// 将已规范化的用户名插入原提示词，保留后续文本并返回新的光标位置。
export function insertPromptMention(prompt: string, range: Pick<PromptMentionRange, 'at' | 'caret'> | null, username: string): { value: string; caret: number } | null {
  if (!range) return null
  const mention = `@${username}`
  const before = prompt.slice(0, range.at)
  const after = prompt.slice(range.caret)
  const suffix = after.length === 0 || !/^\s/.test(after) ? ' ' : ''
  return { value: `${before}${mention}${suffix}${after}`, caret: before.length + mention.length + suffix.length }
}

// 将输入框里的提示词同时写入节点运行态和画布数据。
export function updatePromptInput(value: string, setPrompt: (value: string) => void, updateNodeData: (patch: { prompt: string }) => void): void {
  setPrompt(value)
  updateNodeData({ prompt: value })
}

// 应用智能建议时同步节点提示词并记录使用情况；是否关闭建议开关由界面事件决定。
export function acceptPromptSuggestion(value: string, setPrompt: (value: string) => void, updateNodeData: (patch: { prompt: string }) => void, clearSuggestions: () => void, markPromptUsed: (value: string) => void): void {
  updatePromptInput(value, setPrompt, updateNodeData)
  clearSuggestions()
  markPromptUsed(value)
}
