// 文件职责：校验项目列表的默认画布身份，并为首页和项目页生成不含会话 ID 的 Studio 入口。
import type { ProjectPageItem } from '@/api/projects'
import { buildStudioUrl } from '@/app/routes'
import { toast } from '@/components/toast'
import React from 'react'
import { Link } from 'react-router'

type Props = Omit<React.ComponentProps<typeof Link>, 'to' | 'state'> & { project: ProjectPageItem }

// 校验项目和画布身份，携带项目 version 进入 Studio；会话统一从当前快照恢复。
export default function ProjectStudioLink({ project, onClick, ...props }: Props) {
  const projectId = typeof project.id === 'string' ? project.id.trim() : ''
  const flows = project.flowData
  const flow = Array.isArray(flows) ? flows[0] : undefined
  const flowId = typeof flow?.flowId === 'string' ? flow.flowId.trim() : ''
  const error = !projectId || project.id !== projectId ? '项目标识无效，请刷新列表后重试'
    : !flow ? '项目尚无可打开的画布'
    : !flowId || flow.flowId !== flowId ? '画布标识无效，请刷新列表后重试' : ''
  return <Link {...props} to={error ? '/projects' : buildStudioUrl({ projectId, flowId })}
    state={{ project: { id: project.id, name: project.name, version: project.version } }}
    onClick={(event) => {
      if (error) { event.preventDefault(); toast(error, 'error') }
      onClick?.(event)
    }} />
}
