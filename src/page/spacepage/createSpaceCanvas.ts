// 将“我的空间”选中的主体或创作档案写入新项目的默认画布，再交给页面跳转。
import type { CanvasResourceConvertRequest } from '@/api/canvasResources'
import { convertCanvasResources, validateCanvasConvertInput } from '@/api/canvasResources'
import { createProjectForStudio, saveProjectFlow } from '@/lib/projects/projectService'
import { getServerFlow } from '@/lib/flows/flowService'
import { orderConvertedResources, projectCanvasResourceNodes } from '@/page/canvaspage/import/canvasResourceNodes'

export type PendingSpaceCanvasCreation = {
  operationId: string
  created?: { projectId: string; flowId: string }
  converted?: Record<string, unknown>[]
}

// 为两处空间入口统一创建“未命名项目”，并写入所选主体或档案。
// 一次操作复用已创建项目和完整转换节点；Entity 不匹配主体业务 ID，保存确认后才进入画布。
export async function createSpaceCanvas(input: CanvasResourceConvertRequest, pending: PendingSpaceCanvasCreation) {
  // 创建项目前复用接口边界校验，超限时不留下空项目。
  const { assetIds, entityIds } = validateCanvasConvertInput(input)

  pending.created ??= await createProjectForStudio({ operationId: pending.operationId, name: '未命名项目' })
  const { projectId, flowId } = pending.created
  if (!pending.converted) {
    const values = await convertCanvasResources({ assetIds, entityIds })
    const checked = projectCanvasResourceNodes(values, [])
    orderConvertedResources(checked, assetIds)
    pending.converted = values
  }

  const flow = await getServerFlow(flowId)
  if (flow.ownerId !== projectId) throw new Error('默认画布与新项目不匹配')
  const converted = pending.converted
  const convertedIds = new Set(converted.map(node => node.id))
  // 保存响应丢失后重试时先读服务端：若整批节点已存在，无需重复插入。
  const alreadySaved = flow.data.nodes.filter(node => convertedIds.has(node.id))
  if (alreadySaved.length === converted.length) {
    return pending.created
  }
  if (alreadySaved.length) throw new Error('默认画布仅包含部分转换节点，请打开项目检查')

  const nodes = orderConvertedResources(projectCanvasResourceNodes(converted, flow.data.nodes), assetIds)
  const saved = await saveProjectFlow({
    id: flowId, projectId, name: flow.name, nodes: [...flow.data.nodes, ...nodes],
    edges: flow.data.edges,
  })
  if (saved.id !== flowId || saved.ownerId !== projectId) throw new Error('保存回执与新项目不匹配')
  return pending.created
}
