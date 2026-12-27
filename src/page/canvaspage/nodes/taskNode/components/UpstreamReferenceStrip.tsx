// 展示参考和 Entity 胶囊入口、分类数量及已有引用卡片，共用原有上传和主体选择流程。
import type { MouseEvent } from 'react'
import { Hint as Tooltip } from '@/components/ui/hint'
import { Button as ActionIcon } from '@/components/AppButton'
import { IconPlus } from '@tabler/icons-react'
import type { UpstreamReferenceDisplayItem } from '@/page/canvaspage/nodes/taskNode/upstreamReferences'
import { UpstreamReferenceCard } from './UpstreamReferenceCard'
import { TaskNodeEntityPicker } from './TaskNodeEntityPicker'
import { useNodeAuditDisplay } from '../useNodeAuditDisplay'

type UpstreamReferenceStripProps = {
  targetNodeId: string
  items: UpstreamReferenceDisplayItem[]
  onRemove: (edgeId: string) => void
  onUpload: () => void
  uploadDisabled: boolean
  disabled?: boolean
  canAddEntity?: boolean
}

// 按现有卡片分类计数和编号，入口与缩略图行留出 12px 间距；审核、空态及上传保持原交互。
export function UpstreamReferenceStrip({
  targetNodeId,
  items,
  onRemove,
  onUpload,
  uploadDisabled,
  disabled = false,
  canAddEntity = false,
}: UpstreamReferenceStripProps) {
  const auditByUrl = useNodeAuditDisplay(targetNodeId)
  const entityCount = items.filter(item => item.sourceKind === 'entity').length
  const referenceCount = items.length - entityCount
  // 阻止按钮点击传到画布，保持原方形入口的事件边界。
  const handleUploadClick = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault()
    event.stopPropagation()
    onUpload()
  }
  return (
    <div className="tc-task-node__upstream-reference-strip flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Tooltip content="上传素材并连接当前节点" delay={180}>
          <ActionIcon type="button" size="sm" variant="outline" disabled={uploadDisabled} onClick={handleUploadClick}
            aria-label={`上传参考素材并连接当前节点${referenceCount > 0 ? `，已连接 ${referenceCount} 个参考` : ''}`}
            className="nodrag h-6.5 w-fit gap-1 rounded-full! border-slate-200 bg-background px-2.5 text-xs font-normal text-slate-600 hover:border-primary/30 hover:bg-primary/5 hover:text-primary">
            <IconPlus className="size-3" aria-hidden /> 参考{referenceCount > 0 ? ` ${referenceCount}` : ''}
          </ActionIcon>
        </Tooltip>
        {canAddEntity && <TaskNodeEntityPicker nodeId={targetNodeId} disabled={disabled} count={entityCount} />}
      </div>
      {items.length > 0 && <div className="flex flex-wrap items-center gap-1.5">
        {items.map((item, index) => <UpstreamReferenceCard key={item.edgeId} item={item} ordinal={index + 1} targetNodeId={targetNodeId}
          onRemove={onRemove} disabled={disabled} auditByUrl={auditByUrl} />)}
        <Tooltip content="上传素材并连接当前节点" delay={180}><ActionIcon size="icon-sm" variant="ghost" aria-label="上传素材并连接当前节点" disabled={uploadDisabled} onClick={handleUploadClick} className="tc-task-node__upstream-reference-add nodrag flex-none size-9.5 min-w-9.5 aspect-square inline-flex items-center justify-center cursor-pointer rounded-md border-dashed border-slate-300 bg-slate-50 text-slate-400 hover:bg-slate-50 hover:text-slate-400 enabled:hover:border-primary/50 enabled:hover:bg-primary/5 enabled:hover:text-primary"><IconPlus size={14} stroke={1.5} /></ActionIcon></Tooltip>
      </div>}
    </div>
  )
}
