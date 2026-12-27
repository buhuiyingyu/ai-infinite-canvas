// 将手写及生成正文统一保存为文本结果 HTML，保留已有结果身份和生成输入。
import { createUuid } from '@/lib/uuid'
import { selectedCanvasResult, type CanvasContent } from '../../canvasContent'

export type TextNodeDisplaySource = {
  kind?: string
  prompt?: string
  inputs?: { prompt?: unknown }
  content?: CanvasContent
  text?: string
}

export type TextNodeDraft = { html: string }

// 提交正文时更新所选结果；首次手写创建并选中文本结果，不把正文写入生成提示词。
export function buildTextNodeRichTextPatch(draft: TextNodeDraft, current: TextNodeDisplaySource) {
  const content = current.content
  if (!content || !Array.isArray(content.results)) throw new Error('文本节点缺少结果容器，无法保存正文')
  const result = selectedCanvasResult({ ...current, kind: 'text' })
  if (result) return { content: { ...content,
    results: content.results.map(item => item.id === result.id ? { ...item, text: draft.html } : item),
  } }
  // 空草稿不创建占位结果；用户首次提交的正文才获得独立且可复用的结果身份。
  if (!draft.html) return { content }
  const created = { id: createUuid(), media_type: 'text' as const, text: draft.html }
  return { content: { ...content, selected_result_id: created.id, results: [...content.results, created] } }
}

// 只比较所选正文 HTML，首次手写及仅改样式均视为修改；提示词不参与正文比较。
export function hasTextNodeDraftChanges(draft: TextNodeDraft, current: TextNodeDisplaySource): boolean {
  const result = selectedCanvasResult({ ...current, kind: 'text' })
  return (typeof result?.text === 'string' ? result.text : '') !== draft.html
}

// 显式提示词补丁同步 inputs.prompt 与运行态投影；正文结果补丁不覆盖提示词。
export function reconcileTextNodePatch(current: Record<string, unknown>, patch: Record<string, unknown>) {
  if (current.kind && current.kind !== 'text') return patch
  const inputs = patch.inputs as Record<string, unknown> | undefined
  const prompt = typeof inputs?.prompt === 'string' ? inputs.prompt : patch.prompt
  if (typeof prompt !== 'string') return patch
  return { ...patch, prompt,
    ...(current.inputs ? { inputs: { ...(current.inputs as Record<string, unknown>), ...inputs, prompt } } : {}) }
}

// 为上游和会话引用返回所选正文原串（可能包含 HTML）；无结果时保留既有 prompt 读取，正文编辑不使用此回退。
export function resolveTextNodePlainText(data: TextNodeDisplaySource): string {
  if (data.content?.results.length) {
    const result = selectedCanvasResult({ ...data, kind: 'text' })
    return typeof result?.text === 'string' ? result.text : ''
  }
  if (data.inputs && Object.prototype.hasOwnProperty.call(data.inputs, 'prompt')) return typeof data.inputs.prompt === 'string' ? data.inputs.prompt : ''
  return typeof data.prompt === 'string' ? data.prompt : ''
}
