// 验证项目与画布版本在创建回执中的运行态边界。
import { afterEach, describe, expect, it } from 'vitest'
import type { CurrentUserResponse } from '@/api/auth'
import type { CreatedProjectDto } from '@/api/projects'
import { useAuth } from '@/stores/authStore'
import { useUIStore } from '@/stores/uiStore'

afterEach(() => {
  useAuth.getState().clear()
  useUIStore.getState().setCurrentProject(null)
})

describe('接口缓存边界', () => {
  it('从完整 me 响应只保留用户、租户和展示名', () => {
    const data = {
      id: 'user-a', tenant_id: 'tenant-a', username: '小明', email: 'unused@example.invalid',
    } as CurrentUserResponse['data']
    useAuth.getState().setUser(data)
    expect(useAuth.getState().user).toEqual({ id: 'user-a', tenant_id: 'tenant-a', username: '小明' })
    expect(useAuth.getState().user).not.toBe(data)
  })

  it('创建响应仍一次初始化项目和首画布，不留下完整回执', () => {
    const project: CreatedProjectDto = {
      operationId: 'operation-a', id: 'project-a', name: '项目 A', version: 0,
      createdAt: '2026-01-01T00:00:00Z',
      flowData: [
        { flowId: 'flow-a', flowName: '画布 A', version: 3, sessionList: [] },
        { flowId: 'flow-b', flowName: '画布 B', version: 4, sessionList: [] },
      ],
    }
    useUIStore.setState({ isDirty: true, pendingInitialView: { kind: 'fit' } })
    useUIStore.getState().initializeCreatedProject(project)
    const state = useUIStore.getState()
    expect(state.currentProject).toEqual({ id: 'project-a', name: '项目 A', version: 0 })
    expect(state.currentFlow).toEqual({ id: 'flow-a', name: '画布 A', source: 'server', ownerType: 'project', ownerId: 'project-a', updatedAt: null })
    expect(state.isDirty).toBe(false)
    expect(state.pendingInitialView).toBeNull()
    expect(state).not.toHaveProperty('projectCreateResponse')
    expect(state).not.toHaveProperty('boundProjectSession')
  })
})
