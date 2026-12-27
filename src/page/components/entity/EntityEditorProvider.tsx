// 在调用区域内协调主体新建、编辑、重命名、删除确认和列表刷新版本。
import React from 'react'
import type { EntityPageItem, EntityType } from '@/api/entity'
import EntityRenameDialog from './EntityRenameDialog'

const EntityEditorDialog = React.lazy(() => import('./EntityEditorDialog'))

export type EntityEditorIntent =
  | { mode: 'create'; initialType: EntityType }
  | { mode: 'edit'; entityId: string }

type EntityEditorContextValue = {
  openCreate: (type?: EntityType) => void
  openEdit: (entityId: string) => void
  openRename: (entityId: string, name: string) => void
  deleting: EntityPageItem | null
  setDeleting: (item: EntityPageItem | null) => void
  managementOpen: boolean
  revision: number
}

const EntityEditorContext = React.createContext<EntityEditorContextValue | null>(null)

// 向各页面暴露共用弹窗入口、管理状态及保存后的列表刷新版本。
export function useEntityEditor(): EntityEditorContextValue {
  const value = React.useContext(EntityEditorContext)
  if (!value) throw new Error('EntityEditorProvider 未挂载')
  return value
}

// 协调主体弹窗，向画布浮层提供关闭保护状态，保存成功后通知列表重新读取服务端数据。
export function EntityEditorProvider({ children }: { children: React.ReactNode }) {
  const [intent, setIntent] = React.useState<EntityEditorIntent | null>(null)
  const [renaming, setRenaming] = React.useState<{ entityId: string; name: string } | null>(null)
  const [deleting, setDeleting] = React.useState<EntityPageItem | null>(null)
  const [revision, setRevision] = React.useState(0)

  const openCreate = React.useCallback((initialType: EntityType = 'character') => {
    setIntent({ mode: 'create', initialType })
  }, [])

  const openEdit = React.useCallback((entityId: string) => {
    if (entityId.trim()) setIntent({ mode: 'edit', entityId })
  }, [])

  // 三点菜单关闭后仍由 Provider 承载重命名表单。
  const openRename = React.useCallback((entityId: string, name: string) => {
    if (entityId.trim()) setRenaming({ entityId, name })
  }, [])

  // 新建和编辑共用表单，子弹窗接管焦点期间保持画布主体列表打开。
  const managementOpen = intent !== null || renaming !== null || deleting !== null
  const value = React.useMemo(() => ({
    openCreate, openEdit, openRename, deleting, setDeleting, managementOpen, revision,
  }), [openCreate, openEdit, openRename, deleting, managementOpen, revision])

  return <EntityEditorContext.Provider value={value}>
    {children}
    {intent && <React.Suspense fallback={null}>
      <EntityEditorDialog
        key={intent.mode === 'edit' ? `edit:${intent.entityId}` : `create:${intent.initialType}`}
        intent={intent}
        onClose={() => setIntent(null)}
        onSaved={() => {
          setRevision((current) => current + 1)
          setIntent(null)
        }}
      />
    </React.Suspense>}
    {renaming && <EntityRenameDialog
      key={renaming.entityId}
      entityId={renaming.entityId}
      initialName={renaming.name}
      onClose={() => setRenaming(null)}
      onSaved={() => {
        setRevision((current) => current + 1)
        setRenaming(null)
      }}
    />}
  </EntityEditorContext.Provider>
}
