// 按画布配置统一展示任务节点尚无内容时的类型图标。
import { useCanvasModelCatalogStore } from '@/stores/canvasModelCatalogStore'
import { useTablerIcon } from '@/components/TablerIcon'
import type { TaskNodeKind } from '../../taskNodeSchema'

type EmptyNodeContentProps = {
  kind: TaskNodeKind
}

// 懒加载与创建入口相同的类型图标；无 Try 时以 54px 居中，有 Try 时以 48px 留位，未就绪时不补图标。
export function EmptyNodeContent({ kind }: EmptyNodeContentProps) {
  const name = useCanvasModelCatalogStore(state => state.config?.node_types.find(item => item.id === kind)?.icon)
  const Icon = useTablerIcon(name)
  return (
    <div className="relative h-full w-full min-h-0 text-muted-foreground">
      {/* 依据外壳内实际渲染的 Try 区域切换布局，避免重复维护配置匹配状态。 */}
      {Icon && <Icon data-node-empty-icon={kind} size={54} stroke={1.5} aria-hidden="true" className="absolute left-1/2 top-1/2 size-[54px] -translate-x-1/2 -translate-y-1/2 [.canvas-node-shell:has([data-canvas-try-actions])_&]:top-[28%] [.canvas-node-shell:has([data-canvas-try-actions])_&]:size-[48px] [.canvas-node-shell:has([data-canvas-try-actions])_&]:translate-y-0" />}
    </div>
  )
}
