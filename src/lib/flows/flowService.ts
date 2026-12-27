// 将资产服务的画布卡片包快照转换为页面运行态。
import type { FlowDto } from './flowTypes'
import { fetchServerFlow } from '@/api/flows'
import { normalizeGraphFlowDto } from './flowGraphAdapter'
import type { CanvasGraph } from '@/page/canvaspage/graphDocument'

const cachedFlows = new Map<string, FlowDto>()

/** 读取已加载或已确认写入的页面快照，供自动保存返回当前画布身份。 */
export function getCachedServerFlow(id: string): FlowDto | null {
  return cachedFlows.get(id) ?? null
}

/** 读取并校验画布；保存后的查询不得低于刚确认的节点版本，旧快照不进入缓存。 */
export async function getServerFlow(id: string, minimumVersions?: ReadonlyMap<string, number>): Promise<FlowDto> {
  const response = await fetchServerFlow(id)
  if (minimumVersions?.size) {
    const nodes = new Map((response.data as CanvasGraph).nodes.map(node => [node.id, node]))
    for (const [nodeId, version] of minimumVersions) {
      const current = nodes.get(nodeId)?.version
      if (typeof current !== 'number' || current < version) throw new Error('画布查询快照早于已确认的节点版本')
    }
  }
  const flow = normalizeGraphFlowDto(response)
  cachedFlows.set(id, flow)
  return flow
}

/** 用已确认写入的图更新页面缓存，供下一次差量保存复用节点版本。 */
export function commitServerFlowGraph(id: string, graph: CanvasGraph): FlowDto {
  const previous = cachedFlows.get(id)
  if (!previous) throw new Error('画布缓存尚未加载，不能确认保存结果')
  const flow = normalizeGraphFlowDto({ ...previous, name: graph.name,
    version: typeof graph.version === 'number' ? graph.version : previous.version, data: graph })
  cachedFlows.set(id, flow)
  return flow
}
