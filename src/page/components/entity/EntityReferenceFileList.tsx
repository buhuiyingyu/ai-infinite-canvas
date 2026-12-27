// 展示主体上传参考图的文件名列表；上传与生成状态由主体编辑弹窗管理。
import { IconPaperclip, IconX } from '@tabler/icons-react'
import type { EntityAssetRef } from '@/api/entity'

// 文件名仅用于浏览器展示，不属于主体资产或生成接口协议。
export type EntityReferenceFile = EntityAssetRef & { fileName: string }

type Props = {
  files: EntityReferenceFile[]
  disabled: boolean
  onRemove: (assetId: string) => void
}

// 在固定高度内纵向展示文件；允许收缩并隐藏横向溢出，避免滚动条挤宽所在网格。
export default function EntityReferenceFileList({ files, disabled, onRemove }: Props) {
  return <ul aria-label="已上传参考图文件列表" className="h-full w-full min-h-0 min-w-0 space-y-2 overflow-x-hidden overflow-y-auto overscroll-contain p-2">
    {files.map((file) => <li key={file.asset_id} className="flex min-w-0 items-center gap-2 rounded-md border border-border bg-white px-2 py-1 text-xs text-muted-foreground">
      <IconPaperclip size={14} className="shrink-0" aria-hidden />
      <span className="min-w-0 flex-1 truncate" title={file.fileName}>{file.fileName}</span>
      <button type="button" aria-label={`移除参考图：${file.fileName}`} disabled={disabled} className="flex size-6 shrink-0 items-center justify-center rounded hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50" onClick={() => onRemove(file.asset_id)}>
        <IconX size={14} aria-hidden />
      </button>
    </li>)}
  </ul>
}
