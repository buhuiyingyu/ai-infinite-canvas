// 直接提交项目改名或删除参数，接口成功后刷新项目列表并交给页面展示。
import { deleteProject, getProjectPage, renameProject, type ProjectPageRequest, type ProjectPageResponse } from '@/api/projects'
import { createUuidV7 } from '@/lib/uuid'

type ProjectTarget = { id: string; version?: number }

/** 共用项目写入与成功后的列表刷新，不补查版本、不缓存请求或处理冲突分支。 */
export function useProjectMutations(onListLoaded: (page: ProjectPageResponse['data']) => void, query: ProjectPageRequest = { size: 20 }) {
  // 成功后调用列表接口，由页面同步展示数据。
  const refreshList = async () => onListLoaded(await getProjectPage(query))

  // 直接提交当前项目 version，成功后刷新列表。
  const rename = async (project: ProjectTarget, name: string) => {
    await renameProject(project.id, { operationId: createUuidV7(), version: project.version!, name })
    await refreshList()
  }

  // 删除直接使用项目 version，包括有效的零版本。
  const remove = async (project: ProjectTarget) => {
    await deleteProject(project.id, { operationId: createUuidV7(), version: project.version! })
    await refreshList()
  }

  return { rename, remove }
}
