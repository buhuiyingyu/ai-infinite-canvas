// 保存插入菜单的屏幕位置、抽线松手时固定的画布落点、来源和打开状态。
import { create } from 'zustand'

type InsertMenuPayload = {
  x: number
  y: number
  flowPosition?: { x: number; y: number }
  edgeId?: string
  fromNodeId?: string
  fromHandle?: string | null
}

type InsertMenuState = {
  open: boolean
  x: number
  y: number
  flowPosition?: { x: number; y: number }
  edgeId?: string
  fromNodeId?: string
  fromHandle?: string | null
  openMenu: (p: InsertMenuPayload) => void
  closeMenu: () => void
}

// 管理菜单打开与关闭，固定画布坐标仅用于本次创建，不进入节点持久化字段。
export const useInsertMenuStore = create<InsertMenuState>((set) => ({
  open: false,
  x: 0,
  y: 0,
  edgeId: undefined,
  fromNodeId: undefined,
  fromHandle: null,
  // 每次打开独立保存画布落点；普通菜单省略时清除上次抽线位置。
  openMenu: (p) =>
    set({
      open: true,
      x: p.x,
      y: p.y,
      flowPosition: p.flowPosition,
      edgeId: p.edgeId,
      fromNodeId: p.fromNodeId,
      fromHandle: p.fromHandle ?? null,
    }),
  // 关闭时清理来源和固定落点，避免下一次创建复用过期坐标。
  closeMenu: () =>
    set({
      open: false,
      flowPosition: undefined,
      edgeId: undefined,
      fromNodeId: undefined,
      fromHandle: null,
    }),
}))

