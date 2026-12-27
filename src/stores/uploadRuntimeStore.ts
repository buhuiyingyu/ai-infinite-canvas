// 管理上传句柄阶段与节点归属，供离页保护和节点上传提示共用。
import { create } from 'zustand'

export type UploadRequestId = string

export type UploadStatus = 'intent-created' | 'queued' | 'uploading' | 'processing' | 'hosted' | 'failed' | 'canceled'

export type UploadHandle = {
  id: UploadRequestId
  status: UploadStatus
  ownerNodeIds: string[]
}

type RegisterUploadIntentInput = {
  id: UploadRequestId
  ownerNodeId?: string | null
}

type UploadRuntimeState = {
  handlesById: Record<UploadRequestId, UploadHandle>
  handleIdsByOwnerNodeId: Record<string, UploadRequestId[]>
  registerUploadIntent: (input: RegisterUploadIntentInput) => void
  bindUploadOwner: (handleId: UploadRequestId, ownerNodeId: string) => void
  setUploadStatus: (handleId: UploadRequestId, status: UploadStatus) => void
  commitUploadHosted: (input: {
    handleId: UploadRequestId
  }) => void
  failUpload: (input: {
    handleId: UploadRequestId
  }) => void
  finishUpload: (handleId: UploadRequestId) => void
}

export type PendingUploadItem = UploadHandle

function normalizeNonEmptyString(value: unknown): string {
  if (typeof value !== 'string') return ''
  return value.trim()
}

function mapHandleIdsByOwner(
  handlesById: Record<UploadRequestId, UploadHandle>,
): Record<string, UploadRequestId[]> {
  const nextMap: Record<string, UploadRequestId[]> = {}
  for (const handle of Object.values(handlesById)) {
    for (const ownerNodeId of handle.ownerNodeIds) {
      if (!nextMap[ownerNodeId]) nextMap[ownerNodeId] = []
      nextMap[ownerNodeId]!.push(handle.id)
    }
  }
  return nextMap
}

// 服务端结果尚未取得时仍属于待完成上传，继续参与离页保护和节点状态判断。
function isPendingStatus(status: UploadStatus): boolean {
  return status === 'intent-created' || status === 'queued' || status === 'uploading' || status === 'processing'
}

// 从当前上传句柄快照筛出未完成项，供界面与离开页面保护共用。
export function derivePendingUploads(handlesById: Record<UploadRequestId, UploadHandle>): UploadHandle[] {
  return Object.values(handlesById).filter((handle) => isPendingStatus(handle.status))
}

// 共享阶段与归属索引，终态句柄由上传服务释放。
export const useUploadRuntimeStore = create<UploadRuntimeState>((set, get) => ({
  handlesById: {},
  handleIdsByOwnerNodeId: {},
  // 统一上传链路显式切换阶段，排队和结果获取都由同一份句柄管理。
  setUploadStatus: (handleId, status) => set((state) => {
    const existing = state.handlesById[handleId]
    if (!existing) return state
    return { handlesById: { ...state.handlesById, [handleId]: { ...existing, status } } }
  }),
  // 登记统一上传阶段与节点归属；文件、结果及错误由逐项回执提供。
  registerUploadIntent: (input) => set((state) => {
    const id = normalizeNonEmptyString(input.id)
    if (!id) return state
    const ownerNodeId = normalizeNonEmptyString(input.ownerNodeId)
    const existing = state.handlesById[id]
    const nextHandle: UploadHandle = {
      id,
      status: existing?.status ?? 'intent-created',
      ownerNodeIds: Array.from(new Set([
        ...(existing?.ownerNodeIds ?? []),
        ...(ownerNodeId ? [ownerNodeId] : []),
      ])),
    }
    const handlesById = {
      ...state.handlesById,
      [id]: nextHandle,
    }
    return {
      ...state,
      handlesById,
      handleIdsByOwnerNodeId: mapHandleIdsByOwner(handlesById),
    }
  }),
  // 为同一上传合并节点归属，重复绑定不增加计数。
  bindUploadOwner: (handleId, ownerNodeId) => set((state) => {
    const normalizedHandleId = normalizeNonEmptyString(handleId)
    const normalizedOwnerNodeId = normalizeNonEmptyString(ownerNodeId)
    if (!normalizedHandleId || !normalizedOwnerNodeId) return state
    const existing = state.handlesById[normalizedHandleId]
    if (!existing) return state
    if (existing.ownerNodeIds.includes(normalizedOwnerNodeId)) return state
    const handlesById = {
      ...state.handlesById,
      [normalizedHandleId]: {
        ...existing,
        ownerNodeIds: [...existing.ownerNodeIds, normalizedOwnerNodeId],
      },
    }
    return {
      ...state,
      handlesById,
      handleIdsByOwnerNodeId: mapHandleIdsByOwner(handlesById),
    }
  }),
  // 终态入口沿用原有的句柄去空白规则，状态写入与中间阶段共用同一路径。
  commitUploadHosted: ({ handleId }) => {
    const id = normalizeNonEmptyString(handleId)
    if (id) get().setUploadStatus(id, 'hosted')
  },
  // 错误正文留在上传回执中，句柄只记录失败阶段。
  failUpload: ({ handleId }) => {
    const id = normalizeNonEmptyString(handleId)
    if (id) get().setUploadStatus(id, 'failed')
  },
  // 释放句柄并同步节点索引，防止已完成上传阻止离页。
  finishUpload: (handleId) => set((state) => {
    const normalized = normalizeNonEmptyString(handleId)
    if (!normalized) return state
    const nextHandles = { ...state.handlesById }
    delete nextHandles[normalized]
    return {
      ...state,
      handlesById: nextHandles,
      handleIdsByOwnerNodeId: mapHandleIdsByOwner(nextHandles),
    }
  }),

}))

export function getPendingUploadCount(): number {
  return derivePendingUploads(useUploadRuntimeStore.getState().handlesById).length
}

// 通过节点索引查询仍在排队、上传或处理中的句柄，供节点上传提示使用。
export function getPendingUploadHandlesByOwnerNodeId(ownerNodeId: string): PendingUploadItem[] {
  const normalizedOwnerNodeId = normalizeNonEmptyString(ownerNodeId)
  if (!normalizedOwnerNodeId) return []
  const state = useUploadRuntimeStore.getState()
  const handleIds = state.handleIdsByOwnerNodeId[normalizedOwnerNodeId] ?? []
  return handleIds
    .map((handleId) => state.handlesById[handleId])
    .filter((handle): handle is UploadHandle => Boolean(handle && isPendingStatus(handle.status)))
}
