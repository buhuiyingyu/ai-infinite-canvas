// 首页、项目列表和 Studio 首次创建共用项目创建流程，每个入口独立维护本次操作。
import React from 'react'
import { useNavigate } from 'react-router'
import { buildStudioUrl } from '@/app/routes'
import { createUuidV7 } from '@/lib/uuid'
import { createProjectForStudio } from './projectService'

type Options = {
  name?: string
  replace?: boolean
  onStart?: () => void
  beforeNavigate?: () => void
  onError: (error: unknown) => void
}

// 创建项目并进入首画布。首页和列表沿用默认名，Studio 首建使用表单名称并替换当前路由。
export function useCreateStudioProject({ name = '未命名项目', replace, onStart, beforeNavigate, onError }: Options) {
  const navigate = useNavigate()
  const [creating, setCreating] = React.useState(false)
  const createLock = React.useRef(false)
  const pendingOperation = React.useRef<Parameters<typeof createProjectForStudio>[0] | null>(null)

  // 同步锁覆盖按钮禁用前的重复点击。同名重试复用操作 ID，修改名称后按新操作提交。
  const createProject = async () => {
    if (createLock.current) return
    createLock.current = true
    setCreating(true)
    try {
      onStart?.()
      if (pendingOperation.current?.name !== name) {
        pendingOperation.current = { operationId: createUuidV7(), name }
      }
      const { projectId, flowId } = await createProjectForStudio(pendingOperation.current)
      beforeNavigate?.()
      navigate(buildStudioUrl({ projectId, flowId }), replace ? { replace: true } : undefined)
    } catch (error) {
      onError(error)
    } finally {
      createLock.current = false
      setCreating(false)
    }
  }

  return { creating, createProject }
}
