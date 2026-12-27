// 将本地媒体通过统一接口导入画布；在途节点不持有文件流，失败只展示错误状态。
import { layoutCanvasBatch, inheritCanvasParent, replaceCanvasPlacementId, CANVAS_RELATION_GAP, type CanvasPlacement } from '../canvasPlacement'
import { beginCanvasNodeFocusBatch, captureCanvasInteraction, type CanvasNodeInsertion } from '../canvasNodeFocus'
import { getNodeAbsPosition, type XY } from '../utils/nodeBounds'
import { estimateNodeRenderSize } from '../nodeSizes'
import { uploadMediaFiles, getUploadDurationSeconds, MediaBatchValidationError, type MediaUploadContext } from '@/lib/assets/mediaUploadService'
import type { MediaUploadPolicy, PreparedMediaFile } from '@/lib/assets/mediaValidation'
import type { Node } from '@xyflow/react'
import { useRFStore } from '@/stores/canvasStore'
import { useUIStore } from '@/stores/uiStore'
import { useAuth } from '@/stores/authStore'
import { useUploadRuntimeStore } from '@/stores/uploadRuntimeStore'
import { toast } from '@/components/toast'
import { projectUnplacedCanvasResourceNodes } from './canvasResourceNodes'
import { CANVAS_UPLOAD_MEDIA_SIZE, CANVAS_UPLOAD_DURATION_SECONDS, CANVAS_UPLOAD_PLACEHOLDER } from './canvasUploadPlaceholder'
import type { GraphNode } from '../graphDocument'

// 复用预检宽高和秒时长供占位标题展示，零值保留、缺失省略；外框比例保护交给布局层，不改写元数据。
function createUploadPlaceholder(item: PreparedMediaFile): Node {
  const hasMediaSize = (item.kind === 'image' || item.kind === 'video')
    && item.width != null && item.height != null
  const durationSeconds = getUploadDurationSeconds(item)
  const data = {
    label: item.file.name, kind: item.kind, status: 'queued', [CANVAS_UPLOAD_PLACEHOLDER]: true,
    ...(hasMediaSize ? { [CANVAS_UPLOAD_MEDIA_SIZE]: { width: item.width, height: item.height } } : {}),
    ...(durationSeconds !== null ? { [CANVAS_UPLOAD_DURATION_SECONDS]: durationSeconds } : {}),
  }
  const size = estimateNodeRenderSize({ kind: item.kind, data })
  return { id: item.id, type: 'taskNode', selected: false, position: { x: 0, y: 0 },
    style: { width: size.w, height: size.h }, data }
}

// 参考上传按目标左侧续排，普通上传先排好整批。粘贴与其他节点共用一次查看全部，回写仅原位替换。
export async function importCanvasMediaFiles(files: readonly File[], input: {
  position: XY
  policy: MediaUploadPolicy
  context: MediaUploadContext
  targetNodeId?: string
  placement?: CanvasPlacement
  centered?: boolean
  interactionVersion?: number
  beforePlace?: (context: CanvasNodeInsertion) => void
}): Promise<void> {
  const interactionVersion = input.interactionVersion ?? captureCanvasInteraction()
  const startNodes = useRFStore.getState().nodes
  const target = startNodes.find(node => node.id === input.targetNodeId)
  const targetPosition = target && getNodeAbsPosition(target, new Map(startNodes.map(node => [node.id, node])))
  const anchor = targetPosition ? { x: targetPosition.x - CANVAS_RELATION_GAP, y: targetPosition.y } : input.position
  const auth = useAuth.getState()
  const ui = useUIStore.getState()
  const projectId = ui.currentProject?.id
  const flowId = ui.currentFlow.id
  // 身份或画布切换后不把旧文件写入新画布，已删除的占位节点也不重新创建。
  const isCurrent = () => {
    const current = useUIStore.getState()
    const identity = useAuth.getState()
    return current.currentProject?.id === projectId && current.currentFlow.id === flowId
      && identity.sessionVersion === auth.sessionVersion && identity.user?.id === auth.user?.id && identity.user?.tenant_id === auth.user?.tenant_id
  }
  // 失败同步当前图与相关历史；重做显示失败信息，不恢复永远等待的占位和预览边。
  const failUpload = (placeholderId: string, message: string) => useRFStore.setState(state => {
    // 仅修改该上传的展示状态，其他节点与各快照布局保持原样。
    const update = (snapshot: { nodes: import('@xyflow/react').Node[]; edges: import('@xyflow/react').Edge[] }) => ({
      nodes: snapshot.nodes.map(node => node.id === placeholderId ? { ...node, data: { ...node.data, status: 'error', lastError: message } } : node),
      edges: snapshot.edges.filter(edge => edge.source !== placeholderId && edge.target !== placeholderId),
    })
    return { ...update(state), historyPast: state.historyPast.map(update), historyFuture: state.historyFuture.map(update) }
  })
  let successCount = 0
  let beforePlace = input.beforePlace
  try {
    await uploadMediaFiles(files, {
      policy: input.policy, context: { ...input.context, is_canva: true },
      onPrepared: items => {
        if (!isCurrent()) throw new DOMException('画布已切换，已取消导入', 'AbortError')
        if (beforePlace && useUIStore.getState().viewOnly) throw new Error('画布已切换为只读，已取消粘贴')
        const context: CanvasNodeInsertion = { interactionVersion, showAll: true }
        const finish = beforePlace && beginCanvasNodeFocusBatch(context)
        try {
          const insert = beforePlace
          beforePlace = undefined
          insert?.(context)
          const current = useRFStore.getState()
          if (input.targetNodeId && !current.nodes.some(node => node.id === input.targetNodeId)) throw new Error('参考目标已删除，已取消添加')
          // 预检期间父组可能移动，按当前父组位置换算。后续连线和替换不再请求查看全部。
          const placeholders = items.map(createUploadPlaceholder)
          const nodes = target ? inheritCanvasParent(current.nodes, target.id, placeholders)
            : layoutCanvasBatch(placeholders, anchor, { align: input.centered ? 'center' : 'start' })
          current.appendImportedNodes(nodes, [], { ...context, placement: input.placement ?? (target
            ? { side: 'left', targetId: target.id, anchor } : { mode: 'exact' }) })
        } finally { finish?.() }
        if (input.targetNodeId) items.forEach(item => useRFStore.getState().connectUploadPlaceholderToNode(item.id, input.targetNodeId!))
        items.forEach(item => useUploadRuntimeStore.getState().bindUploadOwner(item.id, item.id))
      },
      onItemComplete: outcome => {
        if (!isCurrent()) return
        const state = useRFStore.getState()
        // 撤销或删除不阻止已完成结果更新相应历史，重做时不能恢复失效占位。
        const visible = state.nodes.some(node => node.id === outcome.id)
        if (![state, ...state.historyPast, ...state.historyFuture].some(snapshot => snapshot.nodes.some(node => node.id === outcome.id))) return
        if (outcome.ok) {
          try {
            const graph = outcome.media.canvasGraph as { nodes?: unknown[] } | undefined
            const current = useRFStore.getState().nodes
            // 占位已排版，正式卡的位置由 Store 从当前图和各自的历史快照继承。
            const projected = projectUnplacedCanvasResourceNodes(graph?.nodes ?? [], current.filter(node => node.id !== outcome.id))
            if (projected.length !== 1 || projected[0].data.kind !== outcome.media.kind) throw new Error('上传结果的画布节点类型无效')
            const serverNode = projected[0].data.graphNode as GraphNode
            if (!Number.isInteger(serverNode.version) || Number(serverNode.version) < 0) throw new Error('上传结果缺少节点版本')
            if (!Number.isFinite(serverNode.position.x) || !Number.isFinite(serverNode.position.y)) throw new Error('上传结果缺少完整的节点坐标')
            // 上传结果提供节点身份和素材；Store 在替换时保留最新占位位置并转接预览边。
            useRFStore.getState().replaceUploadPlaceholderWithServerNode(outcome.id, projected[0])
            // 只有替换成功后才转接序列，避免下一次上传丢掉已预留的第二格。
            replaceCanvasPlacementId(outcome.id, projected[0].id)
            useUploadRuntimeStore.getState().bindUploadOwner(outcome.id, projected[0].id)
            if (visible) successCount += 1
            if (visible && input.targetNodeId) {
              if (!useRFStore.getState().edges.some(edge => edge.source === projected[0].id && edge.target === input.targetNodeId)) {
                toast('素材已添加，但当前节点未连接', 'warning')
              }
            }
          } catch (error) {
            failUpload(outcome.id, error instanceof Error ? error.message : '上传结果缺少画布节点')
            toast(error instanceof Error ? error.message : '上传结果缺少画布节点', 'error')
          }
        } else {
          failUpload(outcome.id, outcome.error.message)
          toast(outcome.error.message, 'error')
        }
      },
    })
    // 完整节点替换占位会触发画布图订阅的防抖保存，不再额外发起一次保存。
    if (successCount > 0 && isCurrent()) toast(`已上传 ${successCount} 个文件`, 'success')
  } catch (error) {
    if (!isCurrent()) return
    // 预检失败时尚未调用 onPrepared，仍允许有效的工作流单独落图。上传阶段失败不会再执行。
    if (!useUIStore.getState().viewOnly) beforePlace?.({ interactionVersion })
    const message = error instanceof MediaBatchValidationError
      ? error.issues.map(issue => `${issue.fileName ? `${issue.fileName}：` : ''}${issue.message}`).join('；')
      : error instanceof Error ? error.message : '媒体上传失败'
    toast(message, 'error')
  }
}
