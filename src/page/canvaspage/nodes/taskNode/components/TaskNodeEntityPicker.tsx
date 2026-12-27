// 在任务节点操作区选择 Entity，并将选中的主体连到当前节点。
import React from 'react'
import { IconLayoutGrid } from '@tabler/icons-react'
import { Button } from '@/components/AppButton'
import { PopoverTrigger } from '@/components/ui/popover'
import { CanvasEntityPopover } from '../../../panels/CanvasEntityPopover'
import EntityCatalog from '@/page/components/entity/EntityCatalog'
import { EntityEditorProvider } from '@/page/components/entity/EntityEditorProvider'
import { connectCanvasEntitiesToNode } from '../../../import/canvasResourceNodes'

// 以胶囊按钮展示已连接主体数量并打开共用面板；数量不含主体视图，确认期间锁住弹层以保护异步回执。
export function TaskNodeEntityPicker({ nodeId, disabled, count }: {
  nodeId: string
  disabled: boolean
  count: number
}) {
  const [open, setOpen] = React.useState(false)
  const [busy, setBusy] = React.useState(false)

  return <EntityEditorProvider>
    <CanvasEntityPopover open={open} onOpenChange={next => { if (!busy) setOpen(next) }} side="top" trigger={
      <PopoverTrigger render={<Button type="button" size="sm" variant="outline" disabled={disabled}
        aria-label={`添加 Entity 并连接当前节点${count > 0 ? `，已连接 ${count} 个 Entity` : ''}`}
        className={`h-6.5 w-fit gap-1 rounded-full! px-2.5 text-xs font-normal ${count > 0
          ? 'border-[#7B5BFF] bg-[#7B5BFF] text-white hover:border-[#7B5BFF] hover:bg-[#7B5BFF] hover:text-white aria-expanded:border-[#7B5BFF] aria-expanded:bg-[#7B5BFF] aria-expanded:text-white'
          : 'border-slate-200 bg-background text-slate-600 hover:border-primary/30 hover:bg-primary/5 hover:text-primary aria-expanded:border-primary/30 aria-expanded:bg-primary/5 aria-expanded:text-primary'}`} />}>
        <IconLayoutGrid className="size-3" aria-hidden /> Entity{count > 0 ? ` ${count}` : ''}
      </PopoverTrigger>
    }>
      <EntityCatalog mode="canvas" open onClose={() => { if (!busy) setOpen(false) }}
        addLabel="添加并连接" onAddToCanvas={async items => {
          if (busy) return
          setBusy(true)
          try {
            await connectCanvasEntitiesToNode(items.map(item => item.entity_id), nodeId)
            setOpen(false)
          } finally {
            setBusy(false)
          }
        }} />
    </CanvasEntityPopover>
  </EntityEditorProvider>
}
