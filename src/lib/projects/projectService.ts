// 处理项目画布在浏览器运行态与服务端图文档之间的转换和保存约束。
import type { Edge, Node } from '@xyflow/react'
import type { FlowDto } from '@/lib/flows/flowTypes'
import { getProjectPage, postCreateProject } from '@/api/projects'
import type { ProjectPageItem } from '@/api/projects'
import { projectPersistedCanvas } from '@/lib/flows/flowGraphAdapter'
import { saveCanvasCardBundles } from '@/lib/flows/cardBundleSave'
import { useUIStore } from '@/stores/uiStore'

export type SaveProjectFlowInput = {
  id?: string
  projectId: string
  name: string
  nodes: Node[]
  edges: Edge[]
}

/** 创建项目并返回 Studio 所需的项目、画布 ID；会话由 Studio 进入后统一准备。 */
export async function createProjectForStudio(payload: { operationId: string; name: string }): Promise<{ projectId: string; flowId: string }> {
  const response = await postCreateProject(payload)
  const project = response.data
  const flowId = project.flowData?.[0]?.flowId
  if (typeof project.id !== 'string' || !project.id.trim() || project.id !== project.id.trim() ||
    typeof flowId !== 'string' || !flowId.trim() || flowId !== flowId.trim()) throw new Error('创建回执缺少有效的项目或画布 ID')
  useUIStore.getState().initializeCreatedProject(project)
  return { projectId: project.id, flowId }
}

/** 供仍需完整项目选项的画布和面板逐页读取，避免只取首页而漏掉旧项目。 */
export async function listAllProjectPages(signal?: AbortSignal): Promise<ProjectPageItem[]> {
  const items: ProjectPageItem[] = []
  const seenCursors = new Set<string>()
  let cursor: string | null = null
  do {
    const page = await getProjectPage({ size: 20, ...(cursor ? { cursor } : {}) }, signal)
    items.push(...page.items)
    cursor = page.nextCursor
    // 服务端游标若不推进，停止并报错，避免无限重复请求。
    if (cursor && seenCursors.has(cursor)) throw new Error('项目列表游标未推进')
    if (cursor) seenCursors.add(cursor)
  } while (cursor)
  return items
}

/** 排除上传展示占位后构造画布并按卡片包差量保存，版本以已读快照为基线。 */
export async function saveProjectFlow(payload: SaveProjectFlowInput): Promise<FlowDto> {
  if (!payload.id) throw new Error('默认画布尚未就绪')
  const data = projectPersistedCanvas({ ...payload, flowId: payload.id })
  return saveCanvasCardBundles(payload.id, data)
}
