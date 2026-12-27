// 组装带编辑引用的远程图片和视频任务所用的提示词。

import type { Edge, Node } from '@xyflow/react'
import { resolveTextNodePlainText } from '../nodes/taskNode/textNodeContent'

// 仅在比较时折叠空白和大小写，保留首段原文的大小写、内部空格和换行。
export function uniquePromptTexts(values: string[]): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const value of values) {
    const text = value.trim()
    const key = text.replace(/\r\n/g, '\n').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').toLowerCase()
    if (!key || seen.has(key)) continue
    seen.add(key)
    result.push(text)
  }
  return result
}

// 按入线顺序只继承文本节点的当前正文。媒体作为参考素材，不把其生成提示词带入下游。
export function collectExecutionPrompts(
  kind: string,
  ownPrompt: string,
  nodes: Node[],
  edges: Edge[],
  targetId: string,
): string[] {
  const sourceIds = new Set<string>()
  for (const edge of edges) {
    if (edge.target === targetId) sourceIds.add(edge.source)
  }

  const upstream: string[] = []
  if (sourceIds.size) {
    const textById = new Map<string, string>()
    for (const node of nodes) {
      if (sourceIds.has(node.id) && node.data?.kind === 'text') {
        textById.set(node.id, resolveTextNodePlainText(node.data))
      }
    }
    for (const id of sourceIds) {
      const text = textById.get(id)
      if (text) upstream.push(text)
    }
  }

  // 顺序也决定了正文重复时保留哪一份原文。
  return uniquePromptTexts(kind === 'video' ? [ownPrompt, ...upstream] : [...upstream, ownPrompt])
}
