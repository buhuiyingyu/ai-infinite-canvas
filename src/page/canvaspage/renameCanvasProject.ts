// 处理画布内的项目改名，只同步项目基础信息，不加载或修改画布内容。
import { fetchAcCanvasSnapshot } from '@/api/flows'
import { renameProject } from '@/api/projects'
import { toast } from '@/components/toast'
import { createUuidV7 } from '@/lib/uuid'
import { useUIStore } from '@/stores/uiStore'

/** 提交当前项目名称并回读画布接口；回读失败保留已保存名称，下次写入前重新获取版本。 */
export async function renameCanvasProject(nextName: string): Promise<void> {
  const { currentProject: project, currentFlow: flow } = useUIStore.getState()
  if (!project?.id || !flow.id || flow.ownerId !== project.id) throw new Error('当前项目信息尚未就绪')
  let expectedProject = project

  // 比较项目对象身份，避免离开后重新进入同一项目时，旧请求覆盖新的运行态。
  const isCurrent = () => {
    const state = useUIStore.getState()
    return state.currentProject === expectedProject && state.currentFlow.id === flow.id
  }

  // 只合并 projectData 的项目名称和版本，不能使用顶层画布 version 作为改名基线。
  const refreshProject = async () => {
    const snapshot = await fetchAcCanvasSnapshot(flow.id!)
    if (snapshot.projectData.id !== project.id) throw new Error('画布快照与当前项目不匹配')
    if (!isCurrent()) return
    expectedProject = { ...expectedProject, name: snapshot.projectData.name, version: snapshot.projectData.version }
    useUIStore.getState().setCurrentProject(expectedProject)
  }

  // 写入前统一读取服务端项目对象，不按版本有无、大小或增量选择处理分支。
  await refreshProject()
  if (!isCurrent() || expectedProject.name === nextName) return
  await renameProject(project.id, { operationId: createUuidV7(), version: expectedProject.version!, name: nextName })
  if (!isCurrent()) return

  // PUT 已成功先更新名称；服务端版本仍只由回读更新，前端不生成或清空版本。
  expectedProject = { ...expectedProject, name: nextName }
  useUIStore.getState().setCurrentProject(expectedProject)
  try {
    await refreshProject()
  } catch {
    if (isCurrent()) toast('项目已重命名，信息刷新失败；下次改名前将重新读取版本', 'warning')
  }
}
