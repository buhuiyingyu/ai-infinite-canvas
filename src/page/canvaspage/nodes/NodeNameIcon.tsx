// 节点名称使用画布配置图标；组保留独立的固定文件夹图标。
import { IconFolder } from '@tabler/icons-react'
import { useCanvasModelCatalogStore } from '@/stores/canvasModelCatalogStore'
import type { TaskNodeKind } from './taskNodeSchema'
import { useTablerIcon } from '@/components/TablerIcon'

// 按 node_types.icon 懒加载图标，组仍使用固定图标；展示和编辑共用尺寸，未就绪时不占位。
export function NodeNameIcon({ kind }: { kind: TaskNodeKind | 'group' }) {
  const name = useCanvasModelCatalogStore(state => state.config?.node_types.find(item => item.id === kind)?.icon)
  const ConfigIcon = useTablerIcon(name)
  const Icon = kind === 'group' ? IconFolder : ConfigIcon
  return Icon ? <Icon data-node-name-icon={kind} aria-hidden className="pointer-events-none size-3.5 shrink-0" stroke={1.7} /> : null
}
