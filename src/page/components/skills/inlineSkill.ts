// 共用 Skill 正文定位和请求投影；只消费实际选中的身份，不扫描同名普通文字。
import type { SkillRef } from '@/api/skillRef'
import { rebaseChatMentions } from '@/page/canvaspage/chat/museRefs'
import type { ChatMention } from '@/page/canvaspage/chat/museRefs'
import type { ChatMaterial } from '@/page/canvaspage/chat/mention/chatMentionMaterials'

// 素材批量改名或解除引用时逐段映射，保留夹在两处改动之间的 Skill，不用整段文本 diff 猜位置。
export function remapSkillsForMentions<T extends SkillRef>(prompt: string, skills: T[], mentions: ChatMention[], materials: ChatMaterial[]): T[] {
  let cursor = 0
  const edits = [...mentions].sort((a, b) => a.start - b.start).flatMap(mention => {
    if (mention.start < cursor || prompt.slice(mention.start, mention.end) !== `@${mention.name}`) return []
    cursor = mention.end
    const item = materials.find(item => mention.sourceKey ? item.sourceKey === mention.sourceKey : item.id === mention.id)
    const length = item && item.type !== 'text' ? item.name.length + 1 : mention.name.length
    return [{ start: mention.start, end: mention.end, delta: length - (mention.end - mention.start) }]
  })
  return skills.map(skill => ({ ...skill, ...(skill.range ? { range: skill.range.map(([start, end]) => [
    start + edits.filter(edit => edit.end <= start).reduce((sum, edit) => sum + edit.delta, 0),
    end + edits.filter(edit => edit.end <= end).reduce((sum, edit) => sum + edit.delta, 0),
  ] as [number, number]) } : {}) }))
}

// 编辑正文后移动已有范围，覆盖标签的改动解除引用；无范围的旧记录保留身份。
export function rebaseSkillRefs<T extends SkillRef>(previous: string, next: string, skills: T[]): T[] {
  return skills.flatMap(skill => {
    if (!skill.range) return [skill]
    const mentions = skill.range.map(([start, end]) => ({ start, end, id: skill.key, name: skill.name, type: 'text' as const }))
    const range = rebaseChatMentions(previous, next, mentions)
      .filter(item => next.slice(item.start, item.end) === `/${skill.name}`)
      .map(item => [item.start, item.end] as [number, number])
    return range.length ? [{ ...skill, range }] : []
  })
}

// 从选择快照投影发送字段；有效标签必须与冻结正文一致，禁止退化成无范围执行。
export function buildSkillRefs(prompt: string, skills: readonly SkillRef[]): SkillRef[] {
  return skills.map(({ key, name, range }) => {
    if (range && (range.length !== 1 || range.some(([start, end]) => !Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end <= start || end > prompt.length || prompt.slice(start, end) !== `/${name}`))) {
      throw new Error('Skill 定位已失效，请重新选择')
    }
    return { key, name, ...(range ? { range: range.map(pair => [...pair] as [number, number]) } : {}) }
  })
}
