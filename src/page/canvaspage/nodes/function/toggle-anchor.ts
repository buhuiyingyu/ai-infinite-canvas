import type { NodeActionModule } from './types'
import { useRFStore } from '@/stores/canvasStore'
import { getNodeProductionMeta, inferProductionNodeMeta } from '../../productionMeta'
import { decideAnchorToggle } from '../taskNode/anchorToggle'
import { toast } from '@/components/toast'

export const toggleAnchorAction: NodeActionModule = {
  execute(context) {
    const state = useRFStore.getState()
    const node = state.nodes.find(node => node.id === context.nodeId)
    if (!node) throw new Error('节点已不存在')
    const meta = getNodeProductionMeta(node)
    const kind = typeof node.data.kind === 'string' ? node.data.kind : undefined
    const decision = decideAnchorToggle({ kind, productionLayer: meta.productionLayer, approvalStatus: meta.approvalStatus })
    if (!decision.visible) throw new Error('当前节点不支持锚点')
    const inferred = inferProductionNodeMeta(kind)
    state.updateNodeData(context.nodeId, decision.active
      ? { productionLayer: inferred.productionLayer, creationStage: inferred.creationStage }
      : { productionLayer: 'anchors', creationStage: 'world_anchor_lock', approvalStatus: 'approved' })
    const message = decision.active ? '已取消锚点' : '已确认为锚点'
    state.appendLog(context.nodeId, `[${new Date().toLocaleTimeString()}] ${message}`)
    toast(message, decision.active ? 'info' : 'success')
  },
}
