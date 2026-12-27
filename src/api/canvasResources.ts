// 请求资产服务将创作档案和 Entity 转为未保存的画布卡片候选，不在接口层改写节点。
import { requestEnvelope } from './client'

export type CanvasResourceConvertRequest = { assetIds?: string[]; entityIds?: string[] }
export type CanvasResourceConvertResponse = { code: number; message?: string; data: { nodes: Record<string, unknown>[] } }

// 构建变量缺失或无效时回退 30；实际服务端上限仍需由后端独立执行。
const configuredConvertMaxIds = Number(import.meta.env.VITE_CANVAS_CONVERT_MAX_IDS)
export const CANVAS_CONVERT_MAX_IDS = Number.isInteger(configuredConvertMaxIds) && configuredConvertMaxIds > 0 ? configuredConvertMaxIds : 30

// 在创建项目或发送转换请求前共用同一上限和业务 ID 校验，避免前置创建留下空项目。
export function validateCanvasConvertInput(input: CanvasResourceConvertRequest): Required<CanvasResourceConvertRequest> {
  const assetIds = input.assetIds ?? []
  const entityIds = input.entityIds ?? []
  const ids = [...assetIds, ...entityIds]
  if (ids.length < 1 || ids.length > CANVAS_CONVERT_MAX_IDS || ids.some(id => typeof id !== 'string' || !id.trim() || id.length > 200)
    || new Set(assetIds).size !== assetIds.length || new Set(entityIds).size !== entityIds.length) {
    throw new Error(`每次只能转换 1 至 ${CANVAS_CONVERT_MAX_IDS} 个不重复的有效素材或 Entity ID`)
  }
  return { assetIds, entityIds }
}

// 按配置限制单次真实业务 ID 总数；返回原始节点供画布边界校验。
export async function convertCanvasResources(input: CanvasResourceConvertRequest, signal?: AbortSignal): Promise<Record<string, unknown>[]> {
  const { assetIds, entityIds } = validateCanvasConvertInput(input)
  const response = await requestEnvelope<CanvasResourceConvertResponse>({
    baseURL: '', url: '/asset/v1/nodes/convert', method: 'POST', data: { assetIds, entityIds }, signal,
  })
  if (!Array.isArray(response.data?.nodes)) throw new Error('画布卡片转换响应无效')
  return response.data.nodes
}
