// 从当前输入区素材派生引用名称和候选分组，并按稳定来源同步草稿中的引用。
import type { ChatAttachmentItem } from '../ChatAttachments'
import type { AttachedDoc } from '../attachedDocs'
import type { ChatMention, ChatMentionTarget } from '../museRefs'

export type ChatMaterial = ChatMentionTarget & { sourceKey: string; originalName?: string; imageUrl?: string | null; previewUrl?: string | null; disabledReason?: string;
  auditViews?: ChatAttachmentItem['auditViews']; entityFunctionType?: ChatAttachmentItem['entityFunctionType'];
  auditStatus?: ChatAttachmentItem['auditStatus']; auditError?: string }

// 图片和视频共用候选展示分组；分组键只用于菜单，不替换素材自身的 type 或引用协议。
export function getChatMaterialGroup(type: ChatMaterial['type']) {
  return type === 'image' || type === 'video' ? 'media' : type
}

// 仅排序候选副本；图片和视频在同组中保持原有混排顺序，完整素材池和已有编号不受影响。
export function sortChatMaterialCandidates(items: ChatMaterial[]): ChatMaterial[] {
  const order = { entity: 0, media: 1, audio: 2, text: 3 }
  return [...items].sort((left, right) => order[getChatMaterialGroup(left.type)] - order[getChatMaterialGroup(right.type)])
}

// 按完整原名精确判重，不去扩展名、空格或改变大小写；仅在末尾追加组内序号。
export function nameChatMaterials(items: ChatMaterial[]): ChatMaterial[] {
  const originals = items.map(item => item.originalName ?? item.name)
  const bases = originals
  const counts = new Map<string, number>()
  bases.forEach(name => counts.set(name, (counts.get(name) ?? 0) + 1))
  const used = new Set(originals.filter((_, index) => counts.get(bases[index]) === 1))
  const indexes = new Map<string, number>()
  return items.map((item, index) => {
    const base = bases[index]
    const ordinal = (indexes.get(base) ?? 0) + 1
    indexes.set(base, ordinal)
    let name = originals[index]
    if (counts.get(base)! > 1) {
      name = `${originals[index]}${ordinal}`
      const numbered = name
      let collision = 2
      while (used.has(name)) name = `${numbered}（${collision++}）`
      used.add(name)
    }
    return { ...item, originalName: originals[index], name }
  })
}

// 从会话素材派生候选；Entity 使用已读取的结果地址，不读取旧主体字段或补预览图。
export function listChatMaterials(media: ChatAttachmentItem[], docs: AttachedDoc[]): ChatMaterial[] {
  return nameChatMaterials([
    ...media.map(item => ({ sourceKey: item.nodeId ? `node:${item.nodeId}` : `upload:${item.key}`, id: item.nodeId ?? `upload:${item.key}`,
      type: item.kind, name: item.label, imageUrl: item.kind === 'entity' ? item.thumbnailUrl : item.thumbnailUrl || (item.kind === 'image' ? item.url : undefined),
      previewUrl: item.url, auditViews: item.auditViews, entityFunctionType: item.entityFunctionType,
      auditStatus: item.isAssetRegistered === true ? 'SUCCESS' as const : item.auditStatus, auditError: item.auditError,
      disabledReason: item.uploadStatus === 'uploading' ? '上传中' : item.uploadStatus === 'failed' ? '上传失败，请移除该素材'
        : item.nodeId && item.kind !== 'text' && item.kind !== 'entity' && (!item.url || /^(blob:|data:)/i.test(item.url)) ? '节点暂无可用素材' : undefined })),
    ...docs.map(item => ({ sourceKey: `doc:${item.id}`, id: `doc:${item.id}`, type: 'text' as const, name: item.name })),
  ])
}

// 名称变化时同步正文及 UTF-16 范围；文本及已移除素材解除绑定并保留名称文字。
export function reconcileChatMentions(draft: string, mentions: ChatMention[], materials: ChatMaterial[]) {
  let text = '', cursor = 0
  const next: ChatMention[] = []
  for (const mention of [...mentions].sort((a, b) => a.start - b.start)) {
    if (mention.start < cursor || draft.slice(mention.start, mention.end) !== `@${mention.name}`) continue
    text += draft.slice(cursor, mention.start)
    const item = materials.find(item => mention.sourceKey ? item.sourceKey === mention.sourceKey : item.id === mention.id)
    if (item && item.type !== 'text') {
      const start = text.length
      text += `@${item.name}`
      next.push({ id: item.id, sourceKey: item.sourceKey, name: item.name, type: item.type, start, end: text.length })
    } else text += mention.name
    cursor = mention.end
  }
  return { draft: text + draft.slice(cursor), mentions: next }
}
