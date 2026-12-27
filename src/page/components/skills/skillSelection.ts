// Skill 的入口参数、选择限制和斜杠范围计算，不依赖 React 或网络。
import type { SkillItem, SkillListRequest, SkillMode } from '@/api/skills'

// 浏览器选择快照在 SkillRef 上附加可选目录元数据；发送和持久化仅投影 key/name/range。
export type SelectedSkill = import('@/api/skillRef').SkillRef & Partial<Omit<SkillItem, 'key' | 'name'>>
export type SkillSlash = { start: number; end: number; query: string }

export const skillModeLabels = { image: '图片', video: '视频', audio: '音频', text: '文本', agent: 'Agent' } as const

// 后端只返回 disabled 而不返回原因，提示不能仅凭媒体类型猜测画布可用性。
export function skillDisabledReason(canvas = false): string {
  return canvas ? '当前模式或画布不可用' : '当前模式不可用'
}

// 所有模式最多选择一个 Skill；非 Agent 模式还要求 mediaTypes 精确等于当前单一模式。
export function canUseSkillMode(mode: SkillMode, skills: readonly SelectedSkill[]): boolean {
  return skills.length <= 1 && (mode === 'agent' || skills.every(skill => skill.mediaTypes?.length === 1 && skill.mediaTypes[0] === mode))
}

// 中文或 Skill 胶囊后可直接输入斜杠；可选胶囊范围使用正文 UTF-16 偏移，返回值仍相对于完整正文。
export function parseSkillSlash(value: string, caret: number, skillRanges: ReadonlyArray<readonly [number, number]> = []): SkillSlash | null {
  if (skillRanges.some(([start, end]) => caret > start && caret < end)) return null
  // 胶囊是独立原子，名称中的英文、数字及斜杠不能影响后续查询；胶囊后的普通 URL／路径仍按原规则排除。
  const boundary = skillRanges.reduce((offset, [, end]) => end <= caret ? Math.max(offset, end) : offset, 0)
  const prefix = value.slice(boundary, caret)
  const match = /(?:^|[^\p{L}\p{N}_:/\\]|[\p{Script=Han}])\/([^\n\r/]{0,100})$/u.exec(prefix)
  return match ? { start: caret - match[1].length - 1, end: caret, query: match[1] } : null
}

// 删除当前斜杠范围并保留前后正文，返回供输入控件恢复焦点的光标位置。
export function removeSkillSlash(value: string, range: SkillSlash): { value: string; caret: number } {
  return { value: value.slice(0, range.start) + value.slice(range.end), caret: range.start }
}

// 归一化列表请求，默认每页 50 条；画布条件与媒体模式独立，搜索覆盖分类，游标由分页状态提供。
export function buildSkillListRequest(input: SkillListRequest): SkillListRequest {
  const query = Array.from(input.query?.trim() ?? '').slice(0, 100).join('')
  return {
    ...(input.mode ? { mode: input.mode } : {}),
    ...(input.canvas !== undefined ? { canvas: input.canvas } : {}),
    ...(input.source ? { source: input.source } : {}),
    ...(query ? { query } : input.categoryId ? { categoryId: input.categoryId } : {}),
    ...(input.cursor ? { cursor: input.cursor } : {}),
    size: input.size ?? 50,
  }
}
