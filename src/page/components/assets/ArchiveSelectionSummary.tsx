// 展示空间页与画布创作档案底栏共用的选中缩略图、数量与清空入口。
import { IconMusic, IconPhoto, IconVideo } from '@tabler/icons-react'
import type { AssetPageItem } from '@/api/assets'
import type { ArchiveMediaKind } from './AssetKindFilter'

type Props = {
  previews: Array<{ asset: AssetPageItem; kind: ArchiveMediaKind }>
  count: number
  disabled: boolean
  onClear: () => void
}

// 仅负责选择摘要展示；缩略图不播放媒体，清空沿用父组件的选择状态与提交锁。
export default function ArchiveSelectionSummary({ previews, count, disabled, onClear }: Props) {
  return <div className="archive-selection-summary">
    <div className="archive-selection-thumbs" aria-hidden="true">
      {previews.map(({ asset, kind }) => {
        const url = asset.mediaDetail.thumbnailUrl || (kind === 'image' ? asset.mediaDetail.publicUrl : null)
        const Placeholder = kind === 'image' ? IconPhoto : kind === 'video' ? IconVideo : IconMusic
        return <span key={asset.assetId}>
          {url ? <img src={url} alt="" draggable={false} /> : <Placeholder size={14} />}
        </span>
      })}
    </div>
    <span role="status" className="archive-selection-count">已选 <b>{count}</b> 个</span>
    <button type="button" className="archive-selection-clear" aria-label="取消全部选择" disabled={disabled} onClick={onClear}>清空</button>
  </div>
}
