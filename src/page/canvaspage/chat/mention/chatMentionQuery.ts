// 供聊天和节点编辑器解析光标前的 @ 查询，不负责菜单渲染或素材筛选。
export type ChatMentionQuery = { at: number; caret: number; filter: string }

// 解析光标前正在输入且尚未出现空白的 @ 查询。
export function readChatMentionQuery(value: string, caret: number): ChatMentionQuery | null {
  const before = value.slice(0, caret)
  const at = before.lastIndexOf('@')
  if (at < 0) return null
  const filter = before.slice(at + 1)
  if (/\s/.test(filter)) return null
  return { at, caret, filter }
}
