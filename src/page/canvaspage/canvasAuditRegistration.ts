// 合并节点生成与会话已确认的审核成功标记，保留节点身份与用户后续编辑。
import { readAssetRegistered, withAssetRegistered } from '@/lib/assets/assetRegistrationFields'
import type { Node } from '@xyflow/react'
import { selectedCanvasResult, readCanvasEntityImages, type CanvasContent, type CanvasResult } from './canvasContent'
import type { GraphNode } from './graphDocument'

// 仅在调用方确认原节点审核通过后合并普通媒体结果，换图后不能提升新选中结果的顶层标记。
export function mergeMediaAuditSuccess(current: Node, result: CanvasResult): Node {
  const previous = current.data.content as CanvasContent
  const matched = previous.results.find(item => item.id === result.id && item.media_type === result.media_type
    && item.asset_id === result.asset_id && item.url === result.url)
  if (!matched) return current
  const content = readAssetRegistered(matched) === true ? previous : { ...previous,
    results: previous.results.map(item => item === matched ? withAssetRegistered(item) : item) }
  return withRegisteredContent(current, content, previous.selected_result_id === result.id)
}

// 按 GCS 地址查找节点生成的成功记录，普通媒体同步顶层标记，Entity 只更新图片结果。
export function mergeAuditSuccess(current: Node, audited: Node, successUrls: ReadonlySet<string>): Node {
  if (current.id !== audited.id || current.data.kind !== audited.data.kind) return current
  if (current.data.kind === 'image' || current.data.kind === 'video') {
    const result = selectedCanvasResult(audited.data)
    if (!result || (readAssetRegistered(result) !== true && (!result.url || !successUrls.has(result.url)))) return current
    return mergeMediaAuditSuccess(current, result)
  }
  if (current.data.kind === 'entity') {
    const previous = current.data.content as CanvasContent
    const original = readCanvasEntityImages(audited.data)
    // 只提升同节点、同结果的图片审核状态；音频及替换后的图片不继承旧标记。
    const results = previous.results.map(result => {
      if (result.media_type !== 'image' || readAssetRegistered(result) === true) return result
      const proven = original.some(old => old.id === result.id && old.type === result.type
        && old.asset_id === result.asset_id && old.url === result.url
        && (readAssetRegistered(old) === true || Boolean(old.url && successUrls.has(old.url))))
      return proven ? withAssetRegistered(result) : result
    })
    if (results.some((result, index) => result !== previous.results[index])) return withRegisteredContent(current, { ...previous, results }, false)
  }
  return current
}

// 同步展示内容和保存基线，无变化时保留原节点引用，避免重复保存。
function withRegisteredContent(current: Node, content: CanvasContent, registered: boolean): Node {
  const raw = current.data.graphNode as GraphNode
  if (content === current.data.content && (!registered || readAssetRegistered(raw) === true)) return current
  // 顶层字段由 graphNode 保存，结果由 content 展示；同步两份容器但不创建新的运行态镜像字段。
  return { ...current, data: { ...current.data, content,
    graphNode: { ...(registered ? withAssetRegistered(raw) : raw), content } } }
}

