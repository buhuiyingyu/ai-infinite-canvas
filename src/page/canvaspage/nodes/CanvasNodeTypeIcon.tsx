// 按画布配置的 Tabler 名称懒加载节点类型图标。
import { useTablerIcon } from '@/components/TablerIcon'
import { useCanvasModelCatalogStore } from '@/stores/canvasModelCatalogStore'

// 配置图标按需就绪后才显示容器，加载中、缺省或未知名称不占用空间。
export function CanvasNodeTypeIcon({ name, className }: { name: string; className?: string }) {
  const Icon = useTablerIcon(name)
  return Icon ? <span className={className}><Icon aria-hidden className="size-4" stroke={1.7} /></span> : null
}

// 素材卡、正文引用和候选按类型订阅并懒加载图标；没有缩略图时使用，未就绪时不补造图标。
export function CanvasNodeKindIcon({ kind, size = 18, className }: { kind: string; size?: number; className?: string }) {
  const name = useCanvasModelCatalogStore(state => state.config?.node_types.find(item => item.id === kind)?.icon)
  const Icon = useTablerIcon(name)
  return Icon ? <Icon aria-hidden size={size} className={className} stroke={1.5} /> : null
}
