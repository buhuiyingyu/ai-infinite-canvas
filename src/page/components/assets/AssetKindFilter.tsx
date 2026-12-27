// 在我的空间与画布创作档案浮层复用同一分段式类型筛选。
import { ChoiceGroup } from '@/components/ChoiceGroup'

export const ARCHIVE_FILE_TYPES = { image: 'IMAGE', video: 'VIDEO', audio: 'AUDIO' } as const
export type ArchiveMediaKind = keyof typeof ARCHIVE_FILE_TYPES
export type AssetKind = 'all' | ArchiveMediaKind

// 暂时隐藏音频分类入口；保留 AUDIO 类型及全部分类中的音频素材，全部不发送 fileType。
const options: { value: AssetKind; label: string }[] = [
  { value: 'all', label: '全部' },
  { value: 'image', label: '图片' },
  { value: 'video', label: '视频' },
]

// 画布浮层分类等宽铺满，内边距、项间距和圆角对齐 Entity 资产切换；空间页与筛选回调不变。
export default function AssetKindFilter({ value, onChange, browseOnly }: {
  value: AssetKind
  onChange: (value: AssetKind) => void
  browseOnly: boolean
}) {
  const filter = <ChoiceGroup
    className={browseOnly ? undefined : 'grid w-full grid-cols-3 gap-0 rounded-[10px] p-[3px] [&>button]:rounded-[8px] [&>button]:border-0 [&>button]:text-[#64748b] [&>button:hover]:text-[#64748b] [&>button[data-pressed]]:text-[#475569] [&>button[data-pressed]:hover]:text-[#475569]'}
    value={value} onValueChange={(next) => onChange(next as AssetKind)} options={options}
  />
  return browseOnly ? <nav aria-label="创作档案类型">{filter}</nav> : filter
}
