// 记录当前画布已展示的节点和本批媒体的首次展开，实例只随聚焦监听存活。
import type { Node } from '@xyflow/react'
import { useRFStore } from '@/stores/canvasStore'
import { selectedCanvasResult } from './canvasContent'

// 仅本次新增的生成占位或空任务可跟随首次结果；上传、已有作品和原地重试不取得镜头。
function followsGeneratedMedia(node: Node): boolean {
  const { kind, source, jobId } = node.data
  return (kind === 'image' || kind === 'video') && (node.type === 'jobNode'
    || (source === 'generate' && (Boolean(jobId) || !selectedCanvasResult(node.data))))
}

// 已展示身份跨批次保留，只有当前批次能在图片或视频就绪后再次检查越界。
export function createCanvasFocusDisplay() {
  const shown = new Set<string>()
  const displayed = new Set<string>()
  const pendingMedia = new Map<string, unknown>()
  const readyMedia = new Map<string, HTMLElement>()

  // 清空当前镜头的媒体等待，不清除此前成功展示过的节点。
  function clear() {
    readyMedia.clear()
    pendingMedia.clear()
    displayed.clear()
  }

  // 记录首次展示的目标，按发起时的 Job 身份限定后续媒体检查。
  function remember(targets: Node[]) {
    for (const node of targets) {
      displayed.add(node.id)
      shown.add(node.id)
      if (followsGeneratedMedia(node)) pendingMedia.set(node.id, node.data.jobId)
    }
  }

  // React Flow 拒绝写入视口时，允许正式节点接替占位后再聚焦一次。
  function retryDisplayed() {
    displayed.forEach(id => shown.delete(id))
  }

  // 移除已删除节点的展示记录和临时 DOM 引用。
  function forget(id: string) {
    shown.delete(id)
    displayed.delete(id)
    pendingMedia.delete(id)
    readyMedia.delete(id)
  }

  // 只有一对一替换继承展示状态和原 Job，返回是否需要补做失败的首次定位。
  function replace(previous: string, ids: string[]): boolean {
    let retryFocus = false
    if (displayed.delete(previous) && ids.length === 1) {
      retryFocus = !shown.has(previous)
      displayed.add(ids[0])
      if (pendingMedia.has(previous)) pendingMedia.set(ids[0], pendingMedia.get(previous))
    }
    pendingMedia.delete(previous)
    readyMedia.delete(previous)
    if (shown.delete(previous) && ids.length === 1) shown.add(ids[0])
    return retryFocus
  }

  // 每个等待中的身份只接收一次就绪事件，重试或旧任务的迟到结果不触发镜头移动。
  function acceptMedia(event: Event): boolean {
    if (!pendingMedia.size || !(event.target instanceof Element)) return false
    const element = event.target.closest<HTMLElement>('.react-flow__node')
    const id = element?.dataset.id
    if (!element || !id || !pendingMedia.has(id)) return false
    const job = pendingMedia.get(id)
    pendingMedia.delete(id)
    const node = useRFStore.getState().nodes.find(item => item.id === id)
    if (!node || node.data.status !== 'success' || node.data.source !== 'generate'
      || !node.data.jobId || (job && job !== node.data.jobId)) return false
    readyMedia.set(id, element)
    return true
  }

  // 等面积结果可能比占位更宽或更高，同一帧读取实际外框用于视口复核，不改动 Store 尺寸。
  function measureMedia(nodes: Node[]) {
    const targets = nodes.filter(node => displayed.has(node.id) && !node.hidden).map(node => {
      const element = readyMedia.get(node.id)
      if (!element) return node
      const { offsetWidth: width, offsetHeight: height } = element
      return { ...node, measured: { ...node.measured, ...(width ? { width } : {}), ...(height ? { height } : {}) } }
    })
    const valid = targets.some(node => readyMedia.has(node.id))
    readyMedia.clear()
    return valid ? targets : []
  }

  return {
    shown, clear, remember, retryDisplayed, forget, replace, acceptMedia, measureMedia,
    // 仅检查是否需要调度帧，实际测量由视口可用后的回调执行。
    get hasReadyMedia() { return readyMedia.size > 0 },
  }
}
