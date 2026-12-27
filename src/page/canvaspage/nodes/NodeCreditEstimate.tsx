// 展示发送按钮前的积分预估，订阅画布业务输入并接收组合输入状态，不参与编辑器保存或生成流程。
import { IconBolt, IconInfoCircle, IconLoader2 } from '@tabler/icons-react'
import { useCallback, useMemo } from 'react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useAuth } from '@/stores/authStore'
import { useUIStore } from '@/stores/uiStore'
import { useRFStore } from '@/stores/canvasStore'
import { useCanvasModelCatalogStore } from '@/stores/canvasModelCatalogStore'
import { buildNodeCreditEstimate, nodeCreditEstimateDependencyKey } from './creditEstimate'
import { useNodeCreditEstimate } from './useNodeCreditEstimate'

// 订阅预估业务字段，将正文及组合输入状态交给分场景防抖；失败保留原有红色提示与接口消息浮层。
export function NodeCreditEstimate({ nodeId, prompt, isComposing = false }: { nodeId: string; prompt: string; isComposing?: boolean }) {
  const dependencyKey = useRFStore(useCallback(state => nodeCreditEstimateDependencyKey(nodeId, state.nodes, state.edges), [nodeId]))
  const config = useCanvasModelCatalogStore(state => state.config)
  const response = useCanvasModelCatalogStore(state => state.response)
  const ready = useCanvasModelCatalogStore(state => state.status === 'ready')
  const userId = useAuth(state => state.user?.id)
  const sessionVersion = useAuth(state => state.sessionVersion)
  const projectId = useUIStore(state => state.currentProject?.id)
  const flowId = useUIStore(state => state.currentFlow.id)
  // 业务键变化才重建回调，计时结束读取最新图；展示字段更新不会延后或取消预估。
  const calculate = useMemo(() => ready && config && response && userId
    ? () => {
      const { nodes, edges } = useRFStore.getState()
      return buildNodeCreditEstimate(nodeId, prompt, nodes, edges, config, response.data.models)
    }
    : null, [ready, config, response, userId, nodeId, prompt, dependencyKey])
  const estimate = useNodeCreditEstimate(calculate, JSON.stringify([userId, sessionVersion, projectId, flowId, nodeId]), { prompt, isComposing })
  if (estimate.status === 'error') return <Tooltip>
    <TooltipTrigger render={<span />} tabIndex={-1} role="status" aria-live="polite" aria-atomic="true"
      className="inline-flex h-8 cursor-pointer items-center gap-1 whitespace-nowrap text-xs text-destructive"
      aria-label={`积分预估失败：${estimate.error}`}>
      预估失败<IconInfoCircle aria-hidden size={14} />
    </TooltipTrigger>
    <TooltipContent>{estimate.error}</TooltipContent>
  </Tooltip>
  const label = estimate.status === 'success' ? `预计消耗 ${estimate.total} 积分`
    : estimate.status === 'loading' ? '正在预估积分' : estimate.reason
  return <span className="inline-flex h-8 items-center gap-1 whitespace-nowrap text-xs tabular-nums text-muted-foreground"
    role="status" aria-live="polite" aria-atomic="true" aria-label={label} title={label}>
    {estimate.status === 'loading' ? <IconLoader2 aria-hidden size={14} className="animate-spin motion-reduce:animate-none" /> : <IconBolt aria-hidden size={14} />}
    <span aria-hidden>{estimate.status === 'success' ? estimate.total : estimate.status === 'loading' ? '计算中' : '—'}</span>
    <span className="sr-only">{label}</span>
  </span>
}
