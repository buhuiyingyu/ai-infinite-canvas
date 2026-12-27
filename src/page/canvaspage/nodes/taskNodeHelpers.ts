// 提供任务端口布局、节点 ID 和任务结果文本提取工具。
import { createUuid } from '@/lib/uuid'
import { Position } from '@xyflow/react'
import type { TaskNodeHandlesConfig } from './taskNodeSchema'
import type { TaskResultDto } from '@/api/types'

export const HANDLE_HORIZONTAL_OFFSET = 20
export const HANDLE_VERTICAL_OFFSET = 36
export const MAX_FRAME_ANALYSIS_SAMPLES = 60

export type HandleLayout = { id: string; pos: Position }

// 同侧端口按数量等分卡片边长，坐标用百分比跟随节点尺寸变化。
export const computeHandleLayout = (handles: HandleLayout[]) => {
  const layout = new Map<string, { top?: string; left?: string }>()
  const grouped = new Map<Position, HandleLayout[]>()

  for (const handle of handles) {
    const group = grouped.get(handle.pos) ?? []
    group.push(handle)
    grouped.set(handle.pos, group)
  }

  for (const [pos, group] of grouped) {
    const axis = pos === Position.Left || pos === Position.Right ? 'top' : 'left'
    group.forEach((handle, index) => {
      layout.set(handle.id, { [axis]: `${((index + 1) / (group.length + 1)) * 100}%` })
    })
  }

  return layout
}

/** 为插入菜单创建的任务节点生成安全 UUID。 */
export const genTaskNodeId = () => createUuid()

const collectTextFromParts = (parts?: any): string => {
  if (!Array.isArray(parts)) return ''
  const buffer: string[] = []
  const pushPart = (part: any) => {
    if (!part) return
    if (typeof part === 'string' && part.trim()) {
      buffer.push(part.trim())
      return
    }
    const candidates: (string | undefined)[] = [
      typeof part.text === 'string' ? part.text : undefined,
      typeof part.content === 'string' ? part.content : undefined,
      typeof part.output_text === 'string' ? part.output_text : undefined,
      typeof part.value === 'string' ? part.value : undefined,
    ]
    candidates.forEach((text) => {
      if (text && text.trim()) {
        buffer.push(text.trim())
      }
    })
    if (Array.isArray(part.content)) {
      part.content.forEach(pushPart)
    }
  }
  parts.forEach(pushPart)
  return buffer.join('').trim()
}

export const extractTextFromResponsePayload = (payload: any): string => {
  if (!payload || typeof payload !== 'object') return ''

  if (typeof payload.text === 'string' && payload.text.trim()) {
    return payload.text.trim()
  }

  if (Array.isArray(payload.output_text)) {
    const merged = payload.output_text
      .map((entry: any) => (typeof entry === 'string' ? entry : ''))
      .join('')
      .trim()
    if (merged) return merged
  }

  if (Array.isArray(payload.output)) {
    const merged = payload.output
      .map((entry: any) => collectTextFromParts(entry?.content))
      .filter(Boolean)
      .join('\n')
      .trim()
    if (merged) return merged
  }

  if (Array.isArray(payload.content)) {
    const merged = collectTextFromParts(payload.content)
    if (merged) return merged
  }

  const choices = payload.choices
  if (Array.isArray(choices) && choices.length > 0) {
    const message = choices[0]?.message
    const choiceText =
      (typeof message?.content === 'string' && message.content.trim()) ||
      collectTextFromParts(message?.content) ||
      (typeof choices[0]?.text === 'string' ? choices[0].text.trim() : '')
    if (choiceText) return choiceText
  }

  const candidates = payload.candidates
  if (Array.isArray(candidates) && candidates.length > 0) {
    const merged = collectTextFromParts(candidates[0]?.content?.parts || candidates[0]?.content)
    if (merged) return merged
  }

  if (payload.result) {
    const nested = extractTextFromResponsePayload(payload.result)
    if (nested) return nested
  }

  return ''
}

export const extractTextFromTaskResult = (task?: TaskResultDto | null): string => {
  if (!task) return ''
  const raw = task.raw as any
  if (raw && typeof raw.text === 'string' && raw.text.trim()) {
    return raw.text.trim()
  }
  const fromResponse = extractTextFromResponsePayload(raw?.response || raw)
  if (fromResponse) return fromResponse
  return ''
}

export const tryParseJsonLike = (value: string): any | null => {
  const trimmed = value.trim()
  if (!trimmed) return null
  const candidates: string[] = []
  const codeBlock = trimmed.match(/```(?:json)?\s*([\s\S]+?)```/i)
  if (codeBlock && codeBlock[1].trim()) {
    candidates.push(codeBlock[1].trim())
  }
  const braceStart = trimmed.indexOf('{')
  const braceEnd = trimmed.lastIndexOf('}')
  if (braceStart !== -1 && braceEnd > braceStart) {
    candidates.push(trimmed.slice(braceStart, braceEnd + 1))
  }
  candidates.push(trimmed)
  for (const candidate of candidates) {
    try {
      return JSON.parse(candidate)
    } catch {
      // ignore parse error and try next candidate
    }
  }
  return null
}

export const isStaticHandlesConfig = (
  handles?: TaskNodeHandlesConfig | null,
): handles is Exclude<TaskNodeHandlesConfig, { dynamic: true }> =>
  Boolean(handles && (!('dynamic' in handles) || !handles.dynamic))

// 从类型定义取得固定端点的身份和朝向，供普通任务与主体卡片共用。
export function getStaticTaskHandles(handles?: TaskNodeHandlesConfig) {
  const fixed = isStaticHandlesConfig(handles) ? handles : undefined
  return {
    targets: (fixed?.targets ?? []).map(handle => ({ id: handle.id, type: handle.type, pos: handle.position ?? Position.Left })),
    sources: (fixed?.sources ?? []).map(handle => ({ id: handle.id, type: handle.type, pos: handle.position ?? Position.Right })),
  }
}
