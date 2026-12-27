import { Button } from '@/components/AppButton'
import React from 'react'
import { useModalState } from '@/storeHooks/useModalState'
import { modals } from '@/stores/modalStore'

import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from './dialog'

export { modals } from '@/stores/modalStore'

// 在根布局展示通用弹窗，并沿用确认回调完成后关闭的时序。
export function ModalsProvider({ children }: { children: React.ReactNode }) {
  const state = useModalState()
  return <>{children}<Dialog open={state.opened} onOpenChange={(open) => { if (!open) modals.closeAll() }}><DialogContent><DialogHeader><DialogTitle>{state.title || '确认操作'}</DialogTitle></DialogHeader>{state.children}<DialogFooter>{state.confirm ? <><Button variant="outline" onClick={modals.closeAll}>{state.labels?.cancel || '取消'}</Button><Button onClick={async () => { await state.confirm?.(); modals.closeAll() }}>{state.labels?.confirm || '确认'}</Button></> : <Button onClick={modals.closeAll}>关闭</Button>}</DialogFooter></DialogContent></Dialog></>
}
