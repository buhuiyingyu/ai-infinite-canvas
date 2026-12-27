// 管理画布 Entity 浮层，将主体转换后加入会话或批量添加到画布。
import { convertChatResources } from '../chat/chatReferencePreparation'
import { chatStorageKey } from '../chat/chatStorage'
import { useUIStore } from '@/stores/uiStore'
import { useEffect, useRef, useState } from 'react'
import { IconLayoutGrid } from '@tabler/icons-react'
import { Button } from '@/components/AppButton'
import { PopoverTrigger } from '@/components/ui/popover'
import { CanvasEntityPopover } from './CanvasEntityPopover'
import EntityCatalog from '@/page/components/entity/EntityCatalog'
import { EntityEditorProvider } from '@/page/components/entity/EntityEditorProvider'
import { useAiChatRuntimeStore } from '@/stores/chatRuntimeStore'
import { toast } from '@/components/toast'
import { convertAndAddCanvasResources } from '../import/canvasResourceNodes'

// 顶部入口使用 500px 无边框主体面板，并限定筛选样式作用域；转换回写仍绑定原会话及浮层。
export default function CanvasEntityMenu({ open, onOpenChange }: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [adding, setAdding] = useState(false)
  const generation = useRef(0)
  useEffect(() => {
    setAdding(false)
    return () => { generation.current += 1 }
  }, [open])
  // 关闭即作废加入请求，重新打开后的选择不会被旧转换回执覆盖。
  const changeOpen = (next: boolean) => {
    if (!next) { generation.current += 1; setAdding(false) }
    onOpenChange(next)
  }
  const selectedCount = useAiChatRuntimeStore((state) => state.runtimeBySessionId[state.currentSessionId]?.selectedEntities.length ?? 0)
  return <EntityEditorProvider>
    <CanvasEntityPopover open={open} onOpenChange={changeOpen} side="bottom"
      className="canvas-entity-menu w-[min(500px,calc(100vw-24px))] border-0 ring-0 shadow-[0_12px_32px_rgba(30,40,60,0.08),0_2px_8px_rgba(30,40,60,0.05)]" trigger={
      <PopoverTrigger render={<Button aria-label="Entity 主体" title="选择 Entity" variant="outline" className="ml-1 h-8 gap-1.5 rounded-lg bg-white px-3 text-[13px] font-normal text-slate-600 shadow-none hover:border-slate-300 hover:bg-white hover:text-foreground" aria-expanded={open} aria-pressed={selectedCount > 0} />}><IconLayoutGrid aria-hidden className="size-3.5" />Entity</PopoverTrigger>
    }>
      <EntityCatalog mode="canvas" open
        confirmBusy={adding} onClose={() => changeOpen(false)}
        onAddToCanvas={async (items) => { await convertAndAddCanvasResources({ entityIds: items.map(item => item.entity_id) }) }}
        onConfirm={async (items) => {
          if (adding) return
          const state = useAiChatRuntimeStore.getState()
          const sessionId = state.currentSessionId
          if (!sessionId || state.transitioning || !state.runtimeBySessionId[sessionId]) {
            toast('当前会话尚未就绪，请稍后重试', 'warning')
            return
          }
          const ui = useUIStore.getState()
          const scope = chatStorageKey('scope', ui.currentProject?.id || '', ui.currentFlow.id || '')
          const version = generation.current
          setAdding(true)
          try {
            const references = await convertChatResources([], items.map(item => item.entity_id))
            const now = useUIStore.getState()
            const chat = useAiChatRuntimeStore.getState()
            if (generation.current !== version || scope !== chatStorageKey('scope', now.currentProject?.id || '', now.currentFlow.id || '')
              || chat.currentSessionId !== sessionId || chat.transitioning) return
            chat.updateSessionRuntime(sessionId, current => {
              const additions = references.map(reference => ({ reference }))
              return { ...current, selectedEntities: [...current.selectedEntities, ...additions] }
            })
            changeOpen(false)
          } catch (error) { if (generation.current === version) toast(error instanceof Error ? error.message : '主体转换失败', 'error') }
          finally { if (generation.current === version) setAdding(false) }
        }}
        onDeleted={() => {
          generation.current += 1
          setAdding(false)
        }} />
    </CanvasEntityPopover>
  </EntityEditorProvider>
}
