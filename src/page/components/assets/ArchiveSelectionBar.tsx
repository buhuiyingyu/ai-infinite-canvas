// 共用创作档案操作条：展示选择摘要及删除、添加操作，状态和业务提交由列表负责。
import { IconPlus, IconTrash } from '@tabler/icons-react'
import { Button } from '@/components/AppButton'
import { ActionBar } from '@/components/ui/action-bar'
import CanvasConvertButton from '@/page/components/CanvasConvertButton'
import type { AssetPageItem } from '@/api/assets'
import type { ArchiveMediaKind } from './AssetKindFilter'
import ArchiveSelectionSummary from './ArchiveSelectionSummary'

type Props = {
  previews: Array<{ asset: AssetPageItem; kind: ArchiveMediaKind }>
  count: number
  busy: boolean
  adding: boolean
  canAdd: boolean
  className: string
  onClear: () => void
  onDelete?: () => void
  onAdd: () => void
}

// 两处入口共享摘要与添加样式；仅提供删除回调时显示删除按钮，窄屏允许换行。
export default function ArchiveSelectionBar({ previews, count, busy, adding, canAdd, className, onClear, onDelete, onAdd }: Props) {
  return <ActionBar aria-label="创作档案批量操作" className={className}>
    <ArchiveSelectionSummary previews={previews} count={count} disabled={busy} onClear={onClear} />
    <div className="ml-auto flex shrink-0 items-center gap-2">
      {onDelete && <Button type="button" variant="destructive" size="icon-sm" className="archive-page-batch-delete"
        aria-label="删除已选创作档案" disabled={busy} onClick={onDelete}>
        <IconTrash className="size-[13px]" aria-hidden />删除
      </Button>}
      <CanvasConvertButton className="archive-page-batch-add" icon={<IconPlus className="size-3.5" aria-hidden />}
        label="添加到画布" selectedCount={count} loading={adding} disabled={!canAdd || busy} onClick={onAdd} />
    </div>
  </ActionBar>
}
