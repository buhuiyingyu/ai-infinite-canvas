// 管理跨画布界面及当前项目、画布运行态。
import { create } from 'zustand'
import type { ProjectCanvasOwnerType } from '@/page/projectpage/projectCanvasEntry'
import type { CreatedProjectDto } from '@/api/projects'
import { useAuth } from './authStore'
import type { MediaPreview } from '@/page/assetpage/components/previewMedia'

let hoveredEdgeClearTimer: ReturnType<typeof setTimeout> | null = null

function getInitialAssetPersistence(): boolean {
  if (typeof window === 'undefined') return true
  try {
    const v = window.localStorage.getItem('canvas_asset_persist')
    if (v === '0') return false
  } catch {
    // ignore
  }
  return true
}

export type WebCutVideoEditPayload = {
  nodeId: string
  videoUrl: string
  videoTitle: string
  onApply: (result: { assetId: string }) => void | Promise<void>
  onClose?: () => void
}

export type PendingInitialView =
  | { kind: 'fit' }
  | null

export type CurrentFlowState = {
  id?: string | null
  name: string
  source: 'local' | 'server'
  ownerType?: ProjectCanvasOwnerType | null
  ownerId?: string | null
}

type UIState = {
  viewOnly: boolean
  setViewOnly: (v: boolean) => void
  hoveredEdgeId: string | null
  hoverEdge: (id: string | null) => void
  unhoverEdgeSoon: () => void
  subflowNodeId: string | null
  closeSubflow: () => void
  activePanel: 'add' | 'gallery' | 'project' | null
  setActivePanel: (p: 'add' | 'gallery' | 'project' | null) => void
  panelAnchorY: number | null
  setPanelAnchorY: (y: number | null) => void
  paramNodeId: string | null
  closeParam: () => void
  preview: MediaPreview | null
  openPreview: (m: MediaPreview) => void
  closePreview: () => void
  edgeRoute: 'smooth' | 'orth'
  currentFlow: CurrentFlowState
  setCurrentFlow: (patch: Partial<CurrentFlowState>) => void
  pendingInitialView: PendingInitialView
  setPendingInitialView: (v: PendingInitialView) => void
  isDirty: boolean
  setDirty: (v: boolean) => void
  currentProject: { id?: string | null; name: string; version?: number; owner?: string | null; ownerId?: string | null; ownerName?: string | null } | null
  setCurrentProject: (p: { id?: string | null; name: string; version?: number; owner?: string | null; ownerId?: string | null; ownerName?: string | null } | null) => void
  initializeCreatedProject: (project: CreatedProjectDto) => void
  promptSuggestMode: 'off' | 'history' | 'semantic'
  webcutVideoEditModal: { open: boolean; payload?: WebCutVideoEditPayload | null }
  openWebCutVideoEditModal: (payload: WebCutVideoEditPayload) => void
  closeWebCutVideoEditModal: () => void
  assetPersistenceEnabled: boolean
}

// 创建跨区域界面状态，集中维护项目回执及画布选择。
export const useUIStore = create<UIState>((set) => ({
  viewOnly: false,
  // 切换当前画布只读状态，同时收起编辑面板与连线悬浮操作。
  setViewOnly: (v) => set({ viewOnly: v, ...(v ? { activePanel: null, hoveredEdgeId: null } : {}) }),
  hoveredEdgeId: null,
  // 回到原连线或剪刀上也要取消待清理计时，连续命中同一条线无需通知订阅者。
  hoverEdge: (id) => {
    if (hoveredEdgeClearTimer) {
      clearTimeout(hoveredEdgeClearTimer)
      hoveredEdgeClearTimer = null
    }
    set(state => state.hoveredEdgeId === id ? state : { hoveredEdgeId: id })
  },
  // 选框内移动会连续报告空白命中，沿用首次移出的时间，避免按钮一直不消失。
  unhoverEdgeSoon: () => {
    if (hoveredEdgeClearTimer) return
    hoveredEdgeClearTimer = setTimeout(() => {
      hoveredEdgeClearTimer = null
      set({ hoveredEdgeId: null })
    }, 180)
  },
  subflowNodeId: null,
  closeSubflow: () => set({ subflowNodeId: null }),
  activePanel: null,
  setActivePanel: (p) => set((state) => (state.activePanel === p ? state : { activePanel: p })),
  panelAnchorY: null,
  setPanelAnchorY: (y) => set((state) => {
    const next = typeof y === 'number' && Number.isFinite(y) ? y : null
    return state.panelAnchorY === next ? state : { panelAnchorY: next }
  }),
  paramNodeId: null,
  closeParam: () => set({ paramNodeId: null }),
  preview: null,
  openPreview: (m) => set({ preview: m }),
  closePreview: () => set({ preview: null }),
  edgeRoute: 'smooth',
  currentFlow: { id: null, name: '未命名', source: 'local', ownerType: 'project', ownerId: null },
  // 切换画布身份时恢复编辑；同画布名称或版本更新不改变只读状态。
  setCurrentFlow: (patch) => set((s) => ({ currentFlow: { ...s.currentFlow, ...(patch||{}) }, ...(patch.id !== undefined && patch.id !== s.currentFlow.id ? { viewOnly: false } : {}) })),
  pendingInitialView: null,
  setPendingInitialView: (v) => set({ pendingInitialView: v }),
  isDirty: false,
  setDirty: (v) => set((state) => (state.isDirty === v ? state : { isDirty: v })),
  currentProject: null,
  // 更新当前选择的项目；创建回执由调用链管理，不在此同步缓存。
  setCurrentProject: (p) => set(s => ({ currentProject: p, ...(p?.id !== s.currentProject?.id ? { viewOnly: false } : {}) })),
  // 创建回执直接初始化项目 version；首画布保存基线仍等待画布读取接口。
  initializeCreatedProject: (project) => {
    const flow = project.flowData[0]
    set({
      currentProject: { id: project.id, name: project.name ?? '未命名项目', version: project.version },
      currentFlow: { id: flow.flowId, name: flow.flowName, source: 'server', ownerType: 'project', ownerId: project.id },
      pendingInitialView: null,
      isDirty: false,
    })
  },
  promptSuggestMode: 'off',
  webcutVideoEditModal: { open: false, payload: null },
  openWebCutVideoEditModal: (payload) => set({ webcutVideoEditModal: { open: true, payload } }),
  closeWebCutVideoEditModal: () => set({ webcutVideoEditModal: { open: false, payload: null } }),
  assetPersistenceEnabled: getInitialAssetPersistence(),
}))

// 用户或租户切换、退出登录时清理当前项目；订阅放在界面状态模块，避免鉴权入口加载画布。
useAuth.subscribe((state, previous) => {
  if (state.user?.id !== previous.user?.id || state.user?.tenant_id !== previous.user?.tenant_id
    || state.sessionVersion !== previous.sessionVersion) useUIStore.getState().setCurrentProject(null)
})
