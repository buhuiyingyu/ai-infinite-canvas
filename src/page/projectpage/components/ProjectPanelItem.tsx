// 画布项目面板中的项目行，保留克隆、删除确认和切换入口。
import { Card } from '@/components/ui/card'
import { PopoverTrigger as UiPopoverTrigger, PopoverContent as UiPopoverContent, Popover as UiPopover } from '@/components/ui/popover'
import { Hint as Tooltip } from '@/components/ui/hint'
import { Button, Button as ActionIcon } from '@/components/AppButton'
import { cn } from 'cn'
import { IconCopy, IconTrash } from '@tabler/icons-react'
import type { ProjectDto } from '@/api/types'
import { motion } from 'framer-motion'

type Props = {
  project: ProjectDto
  current: boolean
  deleting: boolean
  deleteOpen: boolean
  onDeleteOpenChange: (open: boolean) => void
  onDelete: () => void
  onClone: () => void
  onSelect: () => void
}

// 由列表统一控制当前确认中的项目，点击确认时先收起浮层，再发起删除。
export default function ProjectPanelItem({ project, current, deleting, deleteOpen, onDeleteOpenChange, onDelete, onClone, onSelect }: Props) {
  return <Card className="mx-3 my-1.5 cursor-pointer p-0 transition-colors hover:bg-accent">
    <div className="flex flex-wrap items-center justify-between p-3 gap-4">
      <div className="flex-1 min-w-0">
        <div className="flex flex-wrap items-center gap-2.5 mb-1.5">
          <motion.div whileHover={{ scale: 1.02 }} transition={{ type: 'spring', stiffness: 400 }}>
            <span className={cn('text-sm leading-normal', current ? 'font-semibold text-primary' : 'font-medium')}>{project.name}</span>
          </motion.div>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5 items-center">
        <motion.div whileHover={{ scale: 1.08 }} whileTap={{ scale: 0.96 }} transition={{ type: 'spring', stiffness: 400 }}>
          <Tooltip content="克隆项目" side="top">
            <ActionIcon size="icon-sm" variant="ghost" onClick={onClone}><IconCopy size={14} /></ActionIcon>
          </Tooltip>
        </motion.div>
        <motion.div whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.96 }} transition={{ type: 'spring', stiffness: 400 }}>
          <UiPopover open={deleteOpen} onOpenChange={open => { if (!open) onDeleteOpenChange(false) }}>
            <UiPopoverTrigger render={<Tooltip content="删除项目" side="top">
              <ActionIcon size="icon-sm" variant="destructive" onClick={() => onDeleteOpenChange(true)} loading={deleting}><IconTrash size={14} /></ActionIcon>
            </Tooltip>} />
            <UiPopoverContent>
              <span className="text-xs">{`确定要删除项目「${project.name}」吗？`}</span>
              <div className="flex flex-wrap items-center gap-2 mt-2" style={{ justifyContent: 'right' }}>
                <Button size="xs" variant="ghost" onClick={() => onDeleteOpenChange(false)}>取消</Button>
                <Button size="xs" variant="destructive" loading={deleting} onClick={() => { onDeleteOpenChange(false); onDelete() }}>删除</Button>
              </div>
            </UiPopoverContent>
          </UiPopover>
        </motion.div>
        <motion.div whileHover={{ scale: 1.04, x: 2 }} whileTap={{ scale: 0.98, x: 0 }} transition={{ type: 'spring', stiffness: 500 }}>
          <Button size="xs" variant="secondary" onClick={onSelect} className="font-medium" style={{ letterSpacing: '0.02em' }}>选择</Button>
        </motion.div>
      </div>
    </div>
  </Card>
}
