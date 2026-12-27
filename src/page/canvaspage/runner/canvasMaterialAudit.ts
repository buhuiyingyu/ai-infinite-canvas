// 审核生成请求的引用快照，将真实成功标记写回上游及保存快照，并在目标失效时取消。
import type { Node } from '@xyflow/react'
import type { CanvasGenerationNode } from '@/api/canvasGeneration'
import { useRFStore } from '@/stores/canvasStore'
import { useUIStore } from '@/stores/uiStore'
import { canvasMaterialAuditKey, useCanvasMaterialAuditStore } from '@/stores/canvasMaterialAuditStore'
import { auditMaterials, readCanvasAuditMaterial } from '../chat/chatAuditMaterials'
import { mergeAuditSuccess } from '../canvasAuditRegistration'

// 只审核最终引用；立即回写真实成功项，返回合并标记后的冻结快照，部分失败先保存当前成功项再抛错。
export async function auditCanvasRequestMaterials(request: CanvasGenerationNode, nodes: Node[], projectId: string, flowId: string, save: () => Promise<void>): Promise<Node[]> {
  const sources = new Map((request.inputs.media_inputs ?? []).map(ref => {
    const source = nodes.find(node => node.id === ref.id)
    if (!source) throw new Error('参考素材节点已不存在')
    return [source.id, source] as const
  }))
  const media = [...sources.values()].map(readCanvasAuditMaterial)
  const key = canvasMaterialAuditKey(projectId, flowId, request.id)
  const controller = new AbortController()
  const byUrl = useCanvasMaterialAuditStore.getState()[key]?.byUrl ?? {}
  const successUrls = new Set(Object.entries(byUrl).filter(([, result]) => result.status === 'SUCCESS').map(([url]) => url))
  let changed = false
  useCanvasMaterialAuditStore.setState({ [key]: { projectId, flowId, byUrl, controller } })
  // 订阅画布身份和引用存在性；来源被删除时也取消，防止旧快照重新保存已删除的素材。
  const checkTarget = () => {
    const ui = useUIStore.getState()
    const currentNodes = useRFStore.getState().nodes
    if (ui.viewOnly || ui.currentProject?.id !== projectId || ui.currentFlow.id !== flowId
      || !currentNodes.some(node => node.id === request.id) || [...sources.keys()].some(id => !currentNodes.some(node => node.id === id))) controller.abort()
  }
  const stopUI = useUIStore.subscribe(checkTarget)
  const stopGraph = useRFStore.subscribe(checkTarget)
  // 使用最新节点合并，保留用户换图、增删视图及其他编辑；不创建撤销记录。
  const writeSuccess = () => {
    checkTarget()
    if (controller.signal.aborted) return
    for (const source of sources.values()) {
      if (controller.signal.aborted) return
      const state = useRFStore.getState()
      const current = state.nodes.find(node => node.id === source.id)
      if (!current) continue
      const next = mergeAuditSuccess(current, source, successUrls)
      if (next !== current) {
        state.patchNodeDataWithoutHistory(current.id, { content: next.data.content, graphNode: next.data.graphNode })
        useUIStore.getState().setDirty(true)
        changed = true
      }
    }
  }
  try {
    checkTarget()
    writeSuccess()
    await auditMaterials(media, byUrl, (url, result) => {
      const current = useCanvasMaterialAuditStore.getState()[key]
      if (!controller.signal.aborted && current?.controller === controller) {
        useCanvasMaterialAuditStore.setState({ [key]: { ...current, byUrl: { ...current.byUrl, [url]: result } } })
        if (result.status === 'SUCCESS') { successUrls.add(url); writeSuccess() }
      }
    }, controller.signal)
    checkTarget()
    controller.signal.throwIfAborted()
    // 冻结参数、引用和结果值不变，只合并对应的成功字段，避免随后快照保存覆盖已写回的 true。
    return nodes.map(node => sources.has(node.id) ? mergeAuditSuccess(node, sources.get(node.id)!, successUrls) : node)
  } catch (error) {
    // Axios 的取消错误不一定是 DOMException；统一为取消，避免显示为生成提交失败。
    if (controller.signal.aborted) throw new DOMException('审核已取消', 'AbortError')
    // 批次部分失败也应保存已通过项；保存失败沿用现有提示并阻止后续生成。
    if (changed) await save()
    throw error
  } finally {
    stopUI()
    stopGraph()
    const current = useCanvasMaterialAuditStore.getState()[key]
    if (current?.controller === controller) {
      // 取消不显示审核失败；仅保留真实成功项供仍在本画布的后续主动发送复用。
      useCanvasMaterialAuditStore.setState({ [key]: { ...current, controller: null,
        byUrl: controller.signal.aborted ? Object.fromEntries(Object.entries(current.byUrl).filter(([, result]) => result.status === 'SUCCESS')) : current.byUrl } })
    }
  }
}
