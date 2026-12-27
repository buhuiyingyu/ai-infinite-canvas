// 节点提示词的编号名称、正文匹配及身份映射，供编辑器和生成请求共用。
import type { SkillRef } from '@/api/skillRef'
import { remapSkillsForMentions } from '@/page/components/skills/inlineSkill'
import { nameChatMaterials, reconcileChatMentions, type ChatMaterial } from '../../chat/mention/chatMentionMaterials'
import { buildMuseRefs, matchesMentionRange, type ChatMention } from '../../chat/museRefs'
import type { AssetMentionRef } from './actionHelpers'
import type { CanvasMediaInput } from '@/api/canvasGeneration'
import { requireReferenceNodeId } from '../../canvasReferenceId'

export type NodePromptMediaInput = CanvasMediaInput

// 样例、反推和整段建议没有编辑器绑定。保留各素材槽位及独立 Skill，清除原正文上的位置和内联 Skill。
export function replaceNodePromptBindings(refs: NodePromptMediaInput[] = [], skills: SkillRef[] = []) {
  return {
    media_inputs: refs.map(({ range: _range, ...slot }) => {
      requireReferenceNodeId(slot.id)
      return slot
    }),
    skill_refs: skills.filter(skill => !skill.range?.length),
  }
}

// 从入线候选派生编号与预览；Entity 携带图片展示数据，均不进入正文或生成请求字段。
export function nodePromptMaterials(options: AssetMentionRef[]): ChatMaterial[] {
  return nameChatMaterials(options.map(option => ({ sourceKey: requireReferenceNodeId(option.nodeId), id: option.nodeId,
    type: option.kind, name: option.displayName, imageUrl: option.thumbnailUrl || undefined,
    previewUrl: option.assetUrl || undefined, auditViews: option.auditViews, entityFunctionType: option.entityFunctionType })))
}

// 仅按保存的来源节点 ID 和正文位置恢复标签，同名素材或共用资产的节点各自独立。
export function readNodePromptMentions(prompt: string, materials: ChatMaterial[], mediaInputs: NodePromptMediaInput[] = []): ChatMention[] {
  const byNodeId = new Map(materials.map(item => [item.sourceKey, item]))
  const mentions: ChatMention[] = []
  for (const ref of mediaInputs) {
    const item = byNodeId.get(requireReferenceNodeId(ref?.id))
    if (!item) continue
    for (const range of ref.range ?? []) {
      // 名称只用于核对原文，普通正文定位和未绑定的 @ 文本不生成标签。
      if (!matchesMentionRange(prompt, ref.name, range)) continue
      mentions.push({ id: item.id, sourceKey: ref.id, type: item.type, name: ref.name, start: range[0], end: range[1] })
    }
  }
  return mentions.sort((a, b) => a.start - b.start)
}

// 画布编辑器必须有明确的来源节点，按来源分组后复用会话的范围排序。
export function groupNodePromptMentions(prompt: string, mentions: ChatMention[]) {
  const bound = mentions.map(item => ({ ...item, id: requireReferenceNodeId(item.sourceKey) }))
  const refs = buildMuseRefs({ prompt, offset: 0, nodes: bound, mentions: bound })
  return new Map(refs.filter(ref => ref.range?.length).map(ref => [ref.id, ref]))
}

// 同一来源优先沿用已绑定的槽位，首次插入按槽位顺序选择，不以名称推断首尾帧身份。
export function selectNodePromptSlot(prompt: string, refs: NodePromptMediaInput[], id: string) {
  const slots = refs.filter(ref => ref.id === id)
  return slots.find(ref => ref.range?.some(range => matchesMentionRange(prompt, ref.name, range)))
    ?? slots[0]
}

// 每个来源的正文引用只写一条；删掉最后一个标签仍保留素材，只有断线才删除来源。
export function writeNodePromptMediaInputs(prompt: string, mentions: ChatMention[], existing: NodePromptMediaInput[] = [], previousPrompt = prompt): NodePromptMediaInput[] {
  const grouped = groupNodePromptMentions(prompt, mentions)
  const refs: NodePromptMediaInput[] = []
  for (const ref of existing) {
    const mention = grouped.get(requireReferenceNodeId(ref?.id))
    if (mention && ref === selectNodePromptSlot(previousPrompt, existing, ref.id)) {
      refs.push({ ...ref, name: mention.name, range: mention.range })
      grouped.delete(ref.id)
      continue
    }
    const { range, ...slot } = ref
    // 业务正文定位只保留未被改写的片段，旧 @ 位置由本次编辑器里的标签重新确定。
    const retained = range?.filter(pair => !matchesMentionRange(previousPrompt, ref.name, pair)
      && previousPrompt.slice(pair[0], pair[1]) === prompt.slice(pair[0], pair[1]))
    refs.push(retained?.length ? { ...slot, range: retained } : slot)
  }
  return refs.concat([...grouped.values()])
}

// 断线时将来源的全部标签降为普通文字，同步平移其他素材和 Skill；仅由调用方确认的断线集合触发，不删除暂未加载的来源。
export function removeNodePromptSources(prompt: string, refs: NodePromptMediaInput[], removed: ReadonlySet<string>, skills?: SkillRef[]): { prompt: string; mediaInputs: NodePromptMediaInput[]; skillRefs?: SkillRef[] } {
  if (!removed.size) return { prompt, mediaInputs: refs, ...(skills ? { skillRefs: skills } : {}) }
  // 仅展开断开来源的标签，其他槽位只平移位置。这样同一来源的多个槽位不会互相覆盖名称。
  const disconnected = refs.filter(ref => removed.has(requireReferenceNodeId(ref?.id)))
  const materials: ChatMaterial[] = disconnected.map(ref => ({ sourceKey: ref.id, id: ref.id, name: ref.name, type: ref.type as ChatMaterial['type'] }))
  const mentions = readNodePromptMentions(prompt, materials, disconnected)
  const { draft } = reconcileChatMentions(prompt, mentions, [])
  const mediaInputs = refs.filter(ref => !removed.has(ref.id)).map(({ range, ...slot }) => {
    const shifted = range?.flatMap(pair => {
      const next = remapNodePromptRange(pair, mentions, [])
      return next ? [next] : []
    })
    return shifted?.length ? { ...slot, range: shifted } : slot
  })
  return { prompt: draft, ...(skills ? { skillRefs: remapSkillsForMentions(prompt, skills, mentions, []) } : {}), mediaInputs }
}

// 引用改名后平移其他业务槽位的 UTF-16 范围；边界落在被替换标签内部时解除定位，不能猜测半个标签的位置。
export function remapNodePromptRange(range: [number, number], mentions: ChatMention[], materials: ChatMaterial[]): [number, number] | null {
  const mapped = range.map(offset => {
    let delta = 0
    for (const mention of mentions) {
      const item = materials.find(item => item.sourceKey === mention.sourceKey)
      const length = item ? item.name.length + 1 : mention.name.length
      if (length === mention.end - mention.start) continue
      if (offset > mention.start && offset < mention.end) return null
      if (offset >= mention.end) delta += length - (mention.end - mention.start)
    }
    return offset + delta
  })
  return mapped[0] === null || mapped[1] === null ? null : [mapped[0], mapped[1]]
}
